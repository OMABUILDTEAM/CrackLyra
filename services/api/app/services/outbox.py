"""Transactional outbox: enqueue notifications inside the business transaction."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.core.timezones import now_utc
from app.db.models import Outbox

logger = get_logger(__name__)


async def enqueue(
    session: AsyncSession,
    *,
    event_type: str,
    payload: dict[str, Any],
    dedupe_key: str | None = None,
) -> None:
    """Write an outbox row in the caller's transaction.

    A `dedupe_key` makes the notification at-most-once even when a webhook or
    booking handler is replayed.
    """
    if dedupe_key is None:
        session.add(
            Outbox(
                id=uuid.uuid4(),
                event_type=event_type,
                payload_json=payload,
                status="pending",
            )
        )
        return

    await session.execute(
        pg_insert(Outbox)
        .values(
            id=uuid.uuid4(),
            event_type=event_type,
            payload_json=payload,
            dedupe_key=dedupe_key,
            status="pending",
        )
        .on_conflict_do_nothing(
            index_elements=[Outbox.dedupe_key],
            index_where=Outbox.dedupe_key.is_not(None),
        )
    )


async def dispatch_pending(session: AsyncSession, *, limit: int = 100) -> int:
    """Mark due outbox rows sent. No email provider is wired locally.

    In production this is where the provider call goes; until then the loop
    records the attempt and logs the event so the outbox pattern is observable.
    """
    moment = now_utc()
    rows = (
        (
            await session.execute(
                select(Outbox)
                .where(Outbox.status == "pending", Outbox.available_at <= moment)
                .order_by(Outbox.created_at)
                .limit(limit)
                .with_for_update(skip_locked=True)
            )
        )
        .scalars()
        .all()
    )
    for row in rows:
        row.attempts += 1
        row.status = "sent"
        row.sent_at = moment
        logger.info("outbox_dispatched", event_type=row.event_type, outbox_id=str(row.id))
    await session.commit()
    return len(rows)
