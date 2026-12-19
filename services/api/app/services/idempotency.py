"""`Idempotency-Key` support for POST endpoints.

A double-clicked "Book" button, or a mobile client retrying after a timeout, must
not create two bookings or two orders. The contract is the common one:

- The first request with a key claims it. While it runs, the stored response is
  NULL, so a concurrent duplicate is told to retry rather than allowed to act.
- The finished response is stored, and every later request with that key and an
  identical body replays it byte for byte, including the status code.
- The same key with a *different* body is a client bug, so it is a 409.
- A request that fails releases its claim, so the client can retry for real.

The claim is committed immediately. That is deliberate: an uncommitted row is
invisible to the duplicate request, which would then race the original.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.db.models import IdempotencyKey

MAX_KEY_LENGTH = 128


@dataclass(frozen=True)
class Replay:
    status_code: int
    body: dict[str, Any]


def _digest(payload: Any) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, default=str, separators=(",", ":")).encode()
    ).hexdigest()


def validate_key(value: str) -> str:
    key = value.strip()
    if not key:
        raise AppError("validation_error", "Idempotency-Key must not be empty", 422)
    if len(key) > MAX_KEY_LENGTH:
        raise AppError(
            "validation_error",
            f"Idempotency-Key must be at most {MAX_KEY_LENGTH} characters",
            422,
        )
    return key


async def claim(
    session: AsyncSession,
    *,
    student_id: uuid.UUID,
    key: str,
    payload: Any,
    ttl_hours: int = 24,
) -> Replay | None:
    """Claim the key, or return the stored response for a replay.

    Raises 409 when the key is in flight or was used for a different request.
    """
    digest = _digest(payload)
    now = datetime.now(UTC)

    # Opportunistic cleanup: expired keys are dead weight and cost one cheap query.
    await session.execute(delete(IdempotencyKey).where(IdempotencyKey.expires_at < now))

    statement = (
        pg_insert(IdempotencyKey)
        .values(
            student_id=student_id,
            key=key,
            request_hash=digest,
            response_json=None,
            created_at=now,
            expires_at=now + timedelta(hours=ttl_hours),
        )
        .on_conflict_do_nothing(index_elements=[IdempotencyKey.student_id, IdempotencyKey.key])
    )
    result = await session.execute(statement.returning(IdempotencyKey.key))
    claimed = result.scalar_one_or_none()
    await session.commit()

    if claimed is not None:
        return None

    row = (
        await session.execute(
            select(IdempotencyKey).where(
                IdempotencyKey.student_id == student_id,
                IdempotencyKey.key == key,
            )
        )
    ).scalar_one_or_none()
    if row is None:  # expired between the insert and the read
        return None

    if row.request_hash != digest:
        raise AppError(
            "conflict",
            "This Idempotency-Key was already used for a different request.",
            409,
        )
    if row.response_json is None:
        raise AppError(
            "conflict",
            "A request with this Idempotency-Key is still in progress.",
            409,
            headers={"Retry-After": "1"},
        )
    return Replay(
        status_code=int(row.response_json.get("status", 200)),
        body=dict(row.response_json.get("body") or {}),
    )


async def remember(
    session: AsyncSession, *, student_id: uuid.UUID, key: str, status_code: int, body: Any
) -> None:
    row = (
        await session.execute(
            select(IdempotencyKey).where(
                IdempotencyKey.student_id == student_id,
                IdempotencyKey.key == key,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        return
    row.response_json = {"status": status_code, "body": json.loads(json.dumps(body, default=str))}
    await session.commit()


async def release(session: AsyncSession, *, student_id: uuid.UUID, key: str) -> None:
    """Drop an unfinished claim so a failed request does not poison the key."""
    await session.execute(
        delete(IdempotencyKey).where(
            IdempotencyKey.student_id == student_id,
            IdempotencyKey.key == key,
            IdempotencyKey.response_json.is_(None),
        )
    )
    await session.commit()
