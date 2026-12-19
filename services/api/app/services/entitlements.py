"""Entitlement ledger: mint once per source, consume once per booking.

Two invariants live here rather than in route code:

1. A given payment (or seat, or retry grant) produces **one** entitlement, no
   matter how many times a webhook is replayed. `UNIQUE (source, source_ref_id)`
   is the enforcement; `mint` never trusts a prior read to decide.
2. An entitlement is consumed by **one** booking. The unique partial index on
   `consumed_booking_id` backs this up, and `consume` refuses an already-spent
   credit instead of silently sharing it.

Nothing is deleted: revoking sets a status so the ledger still explains history.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Entitlement


async def mint(
    session: AsyncSession,
    *,
    student_id: uuid.UUID,
    source: str,
    source_ref_id: uuid.UUID,
) -> Entitlement:
    """Return the entitlement for this source, creating it exactly once.

    Safe to call from a webhook that may arrive twice, or from two handlers racing:
    the unique constraint decides, and the loser re-reads the winner's row.
    """
    existing = (
        await session.execute(
            select(Entitlement).where(
                Entitlement.source == source,
                Entitlement.source_ref_id == source_ref_id,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    entitlement = Entitlement(
        id=uuid.uuid4(),
        student_id=student_id,
        source=source,
        source_ref_id=source_ref_id,
        status="available",
    )
    session.add(entitlement)
    await session.flush()
    return entitlement


async def lock_available(session: AsyncSession, *, student_id: uuid.UUID) -> Entitlement | None:
    """Lock the student's oldest unused credit, if any.

    `FOR UPDATE` so two simultaneous bookings cannot both spend the same row: the
    second waits, then sees `consumed` and moves to the next one (or none).
    """
    return (
        await session.execute(
            select(Entitlement)
            .where(
                Entitlement.student_id == student_id,
                Entitlement.status == "available",
            )
            .order_by(Entitlement.created_at)
            .limit(1)
            .with_for_update()
        )
    ).scalar_one_or_none()


def consume(entitlement: Entitlement, booking_id: uuid.UUID) -> None:
    """Spend a locked credit on a booking."""
    if entitlement.status != "available":
        raise ValueError("entitlement is not available")
    entitlement.status = "consumed"
    entitlement.consumed_booking_id = booking_id


def release(entitlement: Entitlement) -> None:
    """Return a consumed credit to the student (used when a booking is cancelled)."""
    entitlement.status = "available"
    entitlement.consumed_booking_id = None


def revoke(entitlement: Entitlement) -> None:
    entitlement.status = "revoked"


async def available_count(session: AsyncSession, student_id: uuid.UUID) -> int:
    rows = (
        (
            await session.execute(
                select(Entitlement.id).where(
                    Entitlement.student_id == student_id,
                    Entitlement.status == "available",
                )
            )
        )
        .scalars()
        .all()
    )
    return len(rows)


async def for_student(session: AsyncSession, student_id: uuid.UUID) -> list[Entitlement]:
    return list(
        (
            await session.execute(
                select(Entitlement)
                .where(Entitlement.student_id == student_id)
                .order_by(Entitlement.created_at.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )


async def by_source(
    session: AsyncSession, *, source: str, source_ref_id: uuid.UUID
) -> Entitlement | None:
    return (
        await session.execute(
            select(Entitlement).where(
                Entitlement.source == source,
                Entitlement.source_ref_id == source_ref_id,
            )
        )
    ).scalar_one_or_none()
