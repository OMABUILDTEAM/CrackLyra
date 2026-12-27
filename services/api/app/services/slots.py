"""Interviewer availability: create, edit, cancel, and list slots.

The database owns the overlap rule (`slots_no_overlap`, a GiST exclusion
constraint on the interviewer's time ranges). This module does not pre-check
overlap; it attempts the write and translates the constraint violation into a
409. A pre-check would be a race, and the constraint is already the truth.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, forbidden, not_found
from app.core.timezones import now_utc
from app.db.models import Profile, Slot
from app.schemas.scheduling import SlotResponse, slot_view
from app.services.booking import expire_holds

MIN_DURATION_MINUTES = 5
MAX_DURATION_MINUTES = 8 * 60


def _overlap_error() -> AppError:
    return AppError(
        "slot_overlap",
        "You already have a slot that overlaps this time.",
        409,
        details={"reason": "interviewer_overlap"},
    )


def _validate_window(start: datetime, end: datetime) -> tuple[datetime, datetime]:
    if start.tzinfo is None or end.tzinfo is None:
        raise AppError(
            "validation_error",
            "start_at and end_at must include a timezone offset (ISO-8601).",
            422,
        )
    if end <= start:
        raise AppError("validation_error", "end_at must be after start_at.", 422)
    minutes = (end - start).total_seconds() / 60
    if minutes < MIN_DURATION_MINUTES:
        raise AppError(
            "validation_error",
            f"A slot must be at least {MIN_DURATION_MINUTES} minutes long.",
            422,
        )
    if minutes > MAX_DURATION_MINUTES:
        raise AppError(
            "validation_error",
            f"A slot cannot be longer than {MAX_DURATION_MINUTES // 60} hours.",
            422,
        )
    return start, end


async def create_slot(
    session: AsyncSession,
    *,
    interviewer_id: uuid.UUID,
    start_at: datetime,
    end_at: datetime,
) -> tuple[Slot, str | None]:
    start, end = _validate_window(start_at, end_at)
    if end <= now_utc():
        raise AppError("validation_error", "A slot must end in the future.", 422)

    slot = Slot(
        id=uuid.uuid4(),
        interviewer_id=interviewer_id,
        start_at_utc=start,
        end_at_utc=end,
        status="open",
    )
    session.add(slot)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _overlap_error() from exc

    interviewer = await session.get(Profile, interviewer_id)
    return slot, interviewer.full_name if interviewer else None


async def get_slot(session: AsyncSession, slot_id: uuid.UUID) -> tuple[Slot, str | None] | None:
    row = (
        await session.execute(
            select(Slot, Profile.full_name)
            .join(Profile, Slot.interviewer_id == Profile.id)
            .where(Slot.id == slot_id)
        )
    ).first()
    if row is None:
        return None
    return row[0], row[1]


async def _owned_slot(session: AsyncSession, slot_id: uuid.UUID, interviewer_id: uuid.UUID) -> Slot:
    slot = (
        await session.execute(select(Slot).where(Slot.id == slot_id).with_for_update())
    ).scalar_one_or_none()
    if slot is None:
        raise not_found("Slot not found")
    if slot.interviewer_id != interviewer_id:
        raise forbidden("This slot belongs to another interviewer.")
    return slot


async def update_slot(
    session: AsyncSession,
    *,
    slot_id: uuid.UUID,
    interviewer_id: uuid.UUID,
    start_at: datetime | None,
    end_at: datetime | None,
) -> tuple[Slot, str | None]:
    slot = await _owned_slot(session, slot_id, interviewer_id)
    if slot.status != "open":
        raise AppError(
            "conflict",
            f"This slot is {slot.status} and can no longer be edited.",
            409,
            details={"status": slot.status},
        )

    start = start_at or slot.start_at_utc
    end = end_at or slot.end_at_utc
    start, end = _validate_window(start, end)
    if end <= now_utc():
        raise AppError("validation_error", "A slot must end in the future.", 422)

    slot.start_at_utc = start
    slot.end_at_utc = end
    slot.version += 1
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _overlap_error() from exc

    interviewer = await session.get(Profile, interviewer_id)
    return slot, interviewer.full_name if interviewer else None


async def cancel_slot(
    session: AsyncSession, *, slot_id: uuid.UUID, interviewer_id: uuid.UUID
) -> tuple[Slot, str | None]:
    slot = await _owned_slot(session, slot_id, interviewer_id)
    if slot.status == "cancelled":
        interviewer = await session.get(Profile, interviewer_id)
        return slot, interviewer.full_name if interviewer else None
    if slot.status in ("held", "booked"):
        raise AppError(
            "conflict",
            "A student already holds or booked this slot. Cancel the booking first.",
            409,
            details={"status": slot.status},
        )

    slot.status = "cancelled"
    slot.hold_expires_at = None
    await session.commit()

    interviewer = await session.get(Profile, interviewer_id)
    return slot, interviewer.full_name if interviewer else None


async def list_open_slots(
    session: AsyncSession,
    *,
    interviewer_id: uuid.UUID | None = None,
    from_at: datetime | None = None,
    to_at: datetime | None = None,
    limit: int = 50,
) -> list[tuple[Slot, str | None]]:
    """List bookable slots. Lapsed holds are released first, so a stale hold is
    never advertised as taken."""
    await expire_holds(session)
    moment = now_utc()

    statement = (
        select(Slot, Profile.full_name)
        .join(Profile, Slot.interviewer_id == Profile.id)
        .where(Slot.status == "open", Slot.end_at_utc > moment)
        .order_by(Slot.start_at_utc)
        .limit(limit)
    )
    if interviewer_id is not None:
        statement = statement.where(Slot.interviewer_id == interviewer_id)
    if from_at is not None:
        statement = statement.where(Slot.start_at_utc >= from_at)
    if to_at is not None:
        statement = statement.where(Slot.start_at_utc < to_at)

    rows = (await session.execute(statement)).all()
    return [(row[0], row[1]) for row in rows]


async def list_own_slots(
    session: AsyncSession, interviewer_id: uuid.UUID, limit: int = 100
) -> list[tuple[Slot, str | None]]:
    interviewer = await session.get(Profile, interviewer_id)
    rows = (
        await session.execute(
            select(Slot)
            .where(Slot.interviewer_id == interviewer_id)
            .order_by(Slot.start_at_utc.desc())
            .limit(limit)
        )
    ).scalars()
    name = interviewer.full_name if interviewer else None
    return [(slot, name) for slot in rows]


def views(rows: list[tuple[Slot, str | None]]) -> list[SlotResponse]:
    return [slot_view(slot, name) for slot, name in rows]


__all__ = [
    "cancel_slot",
    "create_slot",
    "get_slot",
    "list_open_slots",
    "list_own_slots",
    "update_slot",
    "views",
]
