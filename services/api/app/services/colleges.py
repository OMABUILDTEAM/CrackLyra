"""College cohorts, hashed invites, and sponsored seat lifecycle."""

from __future__ import annotations

import hashlib
import secrets
import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, forbidden, not_found
from app.core.timezones import now_utc
from app.db.models import Booking, Cohort, College, Profile, Seat

INVITE_CODE_BYTES = 24


def hash_invite_code(code: str) -> str:
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


def _translate_integrity(exc: IntegrityError, message: str) -> AppError:
    return AppError("conflict", message, 409)


async def create_college(session: AsyncSession, *, name: str, domain: str | None) -> College:
    domain_value = domain.strip().lower() if domain and domain.strip() else None
    if domain_value is not None and "@" in domain_value:
        raise AppError("validation_error", "domain must be a hostname, not an email.", 422)
    college = College(id=uuid.uuid4(), name=name.strip(), domain=domain_value)
    session.add(college)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _translate_integrity(exc, "A college with this domain already exists.") from exc
    return college


async def list_colleges(session: AsyncSession) -> list[College]:
    return list((await session.execute(select(College).order_by(College.name))).scalars().all())


async def create_cohort(session: AsyncSession, *, college_id: uuid.UUID, name: str) -> Cohort:
    if await session.get(College, college_id) is None:
        raise not_found("College not found")
    cohort = Cohort(id=uuid.uuid4(), college_id=college_id, name=name.strip())
    session.add(cohort)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _translate_integrity(
            exc, "A cohort with this name already exists for this college."
        ) from exc
    return cohort


async def list_cohorts(
    session: AsyncSession, *, college_id: uuid.UUID | None = None
) -> list[tuple[Cohort, str]]:
    statement = select(Cohort, College.name).join(College, Cohort.college_id == College.id)
    if college_id is not None:
        statement = statement.where(Cohort.college_id == college_id)
    statement = statement.order_by(Cohort.created_at.desc())
    rows = (await session.execute(statement)).all()
    return [(row[0], row[1]) for row in rows]


async def get_cohort(session: AsyncSession, cohort_id: uuid.UUID) -> tuple[Cohort, str]:
    row = (
        await session.execute(
            select(Cohort, College.name)
            .join(College, Cohort.college_id == College.id)
            .where(Cohort.id == cohort_id)
        )
    ).first()
    if row is None:
        raise not_found("Cohort not found")
    return row[0], row[1]


def ensure_college_owns(cohort: Cohort, college_id: uuid.UUID | None) -> None:
    if cohort.college_id != college_id:
        raise forbidden("This cohort belongs to another college.")


async def create_invites(
    session: AsyncSession, *, cohort_id: uuid.UUID, count: int
) -> list[tuple[Seat, str]]:
    cohort = await session.get(Cohort, cohort_id)
    if cohort is None:
        raise not_found("Cohort not found")
    if count < 1 or count > 200:
        raise AppError("validation_error", "count must be between 1 and 200.", 422)

    created: list[tuple[Seat, str]] = []
    for _ in range(count):
        code = f"crk_{secrets.token_urlsafe(INVITE_CODE_BYTES)}"
        seat = Seat(
            id=uuid.uuid4(),
            cohort_id=cohort.id,
            invite_code_hash=hash_invite_code(code),
            status="available",
        )
        session.add(seat)
        created.append((seat, code))
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _translate_integrity(exc, "Could not generate unique invite codes.") from exc
    return created


async def list_seats(session: AsyncSession, *, cohort_id: uuid.UUID) -> list[Seat]:
    return list(
        (
            await session.execute(
                select(Seat).where(Seat.cohort_id == cohort_id).order_by(Seat.created_at.desc())
            )
        )
        .scalars()
        .all()
    )


async def revoke_seat(session: AsyncSession, *, seat_id: uuid.UUID) -> Seat:
    seat = (
        await session.execute(
            select(Seat)
            .where(Seat.id == seat_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if seat is None:
        raise not_found("Seat not found")
    if seat.status == "used":
        raise AppError("conflict", "This seat has already been used for an interview.", 409)
    if seat.status != "revoked":
        seat.status = "revoked"
        await session.commit()
    return seat


async def redeem_invite(session: AsyncSession, *, student_id: uuid.UUID, code: str) -> Seat:
    digest = hash_invite_code(code)
    row = (
        await session.execute(
            select(Seat, Cohort.college_id)
            .join(Cohort, Seat.cohort_id == Cohort.id)
            .where(Seat.invite_code_hash == digest)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).first()
    if row is None:
        raise not_found("Invite code not found")
    seat, college_id = row

    if seat.status == "claimed" and seat.claimed_by_student_id == student_id:
        return seat
    if seat.status != "available":
        raise AppError(
            "seat_unavailable",
            "This invite code has already been used or revoked.",
            409,
            details={"status": seat.status},
        )

    seat.status = "claimed"
    seat.claimed_by_student_id = student_id
    seat.claimed_at = now_utc()
    profile = await session.get(Profile, student_id)
    if profile is not None:
        profile.college_id = college_id
    await session.commit()
    return seat


async def cohort_progress(session: AsyncSession, *, cohort_id: uuid.UUID) -> dict[str, int]:
    rows = (
        await session.execute(
            select(Seat.status, func.count())
            .where(Seat.cohort_id == cohort_id)
            .group_by(Seat.status)
        )
    ).all()
    counts = {str(status): int(count) for status, count in rows}
    total = sum(counts.values())

    student_ids = (
        (
            await session.execute(
                select(Seat.claimed_by_student_id).where(
                    Seat.cohort_id == cohort_id, Seat.claimed_by_student_id.is_not(None)
                )
            )
        )
        .scalars()
        .all()
    )

    booked = 0
    completed = 0
    if student_ids:
        booking_rows = (
            await session.execute(
                select(Booking.status, func.count())
                .where(
                    Booking.student_id.in_(student_ids),
                    Booking.status.in_(("confirmed", "completed")),
                )
                .group_by(Booking.status)
            )
        ).all()
        booking_counts = {str(status): int(count) for status, count in booking_rows}
        booked = booking_counts.get("confirmed", 0) + booking_counts.get("completed", 0)
        completed = booking_counts.get("completed", 0)

    return {
        "total_seats": total,
        "available": counts.get("available", 0),
        "claimed": counts.get("claimed", 0),
        "used": counts.get("used", 0),
        "revoked": counts.get("revoked", 0),
        "students": len([sid for sid in set(student_ids) if sid is not None]),
        "bookings_confirmed": booked,
        "bookings_completed": completed,
    }
