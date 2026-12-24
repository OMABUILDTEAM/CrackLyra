"""Booking state machine, hold expiry, and payment reconciliation.

The invariants this module is responsible for:

- A slot has at most one **active** booking. The database enforces it
  (`bookings_active_slot_uidx`); the winner is decided by row locks, not by a
  check-then-write, because a check-then-write loses under concurrency.
- A booking is only `confirmed` once it is funded — by an entitlement consumed in
  the same transaction, a sponsored seat, or a captured payment.
- A hold that lapses releases the slot. Expiry happens lazily (on the next
  booking attempt for that slot) *and* via the reaper, so a stale row cannot
  block a real student waiting for that time.
- Cancelling a future interview returns the credit. Within the interview itself
  it does not: the interviewer's time is already spent.

Nothing here calls the network. Order creation is in `payments.py`, so the
railway for money stays in one place.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, forbidden, not_found
from app.core.logging import get_logger
from app.core.timezones import now_utc
from app.db.models import Booking, Entitlement, Order, Profile, Seat, Slot
from app.services import entitlements as ledger
from app.services import outbox

logger = get_logger(__name__)

ACTIVE_STATUSES = ("held", "pending_payment", "confirmed")
FUNDED_STATUSES = ("confirmed", "completed")


@dataclass
class BookingOutcome:
    booking: Booking
    order: Order | None = None
    entitlement: Entitlement | None = None


async def _enqueue_confirmation(session: AsyncSession, booking: Booking) -> None:
    await outbox.enqueue(
        session,
        event_type="booking_confirmed",
        payload={
            "booking_id": str(booking.id),
            "student_id": str(booking.student_id),
            "slot_id": str(booking.slot_id),
            "start_at_utc": booking.start_at_utc.isoformat(),
            "end_at_utc": booking.end_at_utc.isoformat(),
        },
        dedupe_key=f"booking_confirmed:{booking.id}",
    )


# --- locking helpers --------------------------------------------------------


async def _lock_slot(session: AsyncSession, slot_id: uuid.UUID) -> Slot | None:
    return (
        await session.execute(
            select(Slot)
            .where(Slot.id == slot_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()


async def _lock_booking(session: AsyncSession, booking_id: uuid.UUID) -> Booking | None:
    return (
        await session.execute(
            select(Booking)
            .where(Booking.id == booking_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()


async def _active_booking_for_slot(session: AsyncSession, slot_id: uuid.UUID) -> Booking | None:
    return (
        await session.execute(
            select(Booking).where(Booking.slot_id == slot_id, Booking.status.in_(ACTIVE_STATUSES))
        )
    ).scalar_one_or_none()


def _translate_integrity_error(exc: IntegrityError) -> AppError:
    """Turn a database constraint into the error the student should see.

    The constraints are the source of truth; this only names them. Anything
    unrecognised is still a conflict, never a 500.
    """
    text = str(exc.orig).lower()
    if "bookings_active_slot_uidx" in text:
        return AppError("slot_unavailable", "This slot is no longer available.", 409)
    if "bookings_no_student_overlap" in text:
        return AppError(
            "conflict",
            "You already have an interview that overlaps this time.",
            409,
            details={"reason": "student_overlap"},
        )
    if "entitlements_consumed_booking_uidx" in text:
        return AppError("conflict", "This booking was already funded.", 409)
    return AppError("conflict", "The booking could not be completed.", 409)


# --- hold expiry ------------------------------------------------------------


async def _fail_pending_orders(session: AsyncSession, booking_id: uuid.UUID) -> int:
    orders = (
        (
            await session.execute(
                select(Order).where(Order.booking_id == booking_id, Order.status == "pending")
            )
        )
        .scalars()
        .all()
    )
    for order in orders:
        order.status = "failed"
    return len(orders)


async def _expire_slot_if_stale(session: AsyncSession, slot: Slot, now: datetime) -> bool:
    """Release a lapsed hold. Returns True when it actually released something.

    A confirmed booking is never expired by a stale timestamp on the slot: the
    payment may have landed while the hold was ticking down.
    """
    if slot.status != "held":
        return False
    if slot.hold_expires_at is None or slot.hold_expires_at > now:
        return False

    booking = await _active_booking_for_slot(session, slot.id)
    if booking is not None and booking.status == "confirmed":
        slot.status = "booked"
        slot.hold_expires_at = None
        return False

    if booking is not None and booking.status in ("held", "pending_payment"):
        booking.status = "cancelled"
        booking.cancel_reason = "hold_expired"
        booking.hold_expires_at = None
        await _fail_pending_orders(session, booking.id)
        logger.info(
            "booking_hold_expired",
            booking_id=str(booking.id),
            slot_id=str(slot.id),
        )

    slot.status = "open"
    slot.hold_expires_at = None
    return True


async def expire_holds(session: AsyncSession, *, now: datetime | None = None) -> int:
    """Reaper entry point: release every hold whose deadline has passed.

    `FOR UPDATE SKIP LOCKED` so two reaper runs (a cron tick and a deploy hook)
    never fight over the same slot.
    """
    moment = now or now_utc()
    slots = (
        (
            await session.execute(
                select(Slot)
                .where(
                    Slot.status == "held",
                    Slot.hold_expires_at.is_not(None),
                    Slot.hold_expires_at <= moment,
                )
                .with_for_update(skip_locked=True)
                .execution_options(populate_existing=True)
            )
        )
        .scalars()
        .all()
    )

    released = 0
    for slot in slots:
        if await _expire_slot_if_stale(session, slot, moment):
            released += 1
    await session.commit()
    return released


# --- booking creation -------------------------------------------------------


async def _ensure_no_student_overlap(
    session: AsyncSession, *, student_id: uuid.UUID, slot: Slot
) -> None:
    overlap = (
        await session.execute(
            select(Booking.id)
            .where(
                Booking.student_id == student_id,
                Booking.status.in_(ACTIVE_STATUSES),
                Booking.start_at_utc < slot.end_at_utc,
                Booking.end_at_utc > slot.start_at_utc,
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    if overlap is not None:
        raise AppError(
            "conflict",
            "You already have an interview that overlaps this time.",
            409,
            details={"reason": "student_overlap"},
        )


async def _reserve(
    session: AsyncSession,
    *,
    student_id: uuid.UUID,
    slot_id: uuid.UUID,
    funding: str,
    hold_minutes: int,
    order: Order | None = None,
    seat: Seat | None = None,
    entitlement: Entitlement | None = None,
) -> Booking:
    """Lock the slot, validate, and write the booking in one transaction."""
    moment = now_utc()
    slot = await _lock_slot(session, slot_id)
    if slot is None:
        raise not_found("Slot not found")

    await _expire_slot_if_stale(session, slot, moment)
    if slot.status != "open":
        raise AppError(
            "slot_unavailable",
            "This slot is no longer available.",
            409,
            details={"status": slot.status},
        )

    await _ensure_no_student_overlap(session, student_id=student_id, slot=slot)

    booking_id = uuid.uuid4()
    hold_expires_at = moment + timedelta(minutes=hold_minutes) if funding == "payment" else None
    booking = Booking(
        id=booking_id,
        slot_id=slot.id,
        student_id=student_id,
        status="pending_payment" if funding == "payment" else "confirmed",
        hold_expires_at=hold_expires_at,
        start_at_utc=slot.start_at_utc,
        end_at_utc=slot.end_at_utc,
        seat_id=seat.id if seat is not None else None,
        entitlement_id=entitlement.id if entitlement is not None else None,
    )
    session.add(booking)
    # Insert the booking before spending the credit: the ledger's
    # `consumed_booking_id` foreign key points at this row, and the ORM does not
    # know the dependency (it is declared only in SQL).
    await session.flush()

    slot.status = "held" if funding == "payment" else "booked"
    slot.hold_expires_at = hold_expires_at

    if entitlement is not None:
        ledger.consume(entitlement, booking_id)
    if seat is not None:
        seat.status = "used"
        seat.used_at = moment
    if order is not None:
        order.booking_id = booking_id
        session.add(order)
    if funding != "payment":
        await _enqueue_confirmation(session, booking)

    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise _translate_integrity_error(exc) from exc

    logger.info(
        "booking_created",
        booking_id=str(booking.id),
        slot_id=str(slot.id),
        funding=funding,
        status=booking.status,
    )
    return booking


async def create_booking(
    session: AsyncSession,
    *,
    student_id: uuid.UUID,
    slot_id: uuid.UUID,
    funding: str,
    hold_minutes: int,
    amount_paise: int = 0,
    seat_id: uuid.UUID | None = None,
) -> BookingOutcome:
    """Book a slot, funded by an entitlement, a seat, or a new payment."""
    if funding == "entitlement":
        entitlement = await ledger.lock_available(session, student_id=student_id)
        if entitlement is None:
            raise AppError(
                "entitlement_unavailable",
                "You have no interview credit available. Buy one to book this slot.",
                409,
                details={"reason": "no_entitlement"},
            )
        booking = await _reserve(
            session,
            student_id=student_id,
            slot_id=slot_id,
            funding="entitlement",
            hold_minutes=hold_minutes,
            entitlement=entitlement,
        )
        return BookingOutcome(booking=booking, entitlement=entitlement)

    if funding == "seat":
        if seat_id is None:  # guarded by the request schema; defensive here
            raise AppError("validation_error", "seat_id is required for seat funding", 422)
        seat = (
            await session.execute(select(Seat).where(Seat.id == seat_id).with_for_update())
        ).scalar_one_or_none()
        if seat is None:
            raise not_found("Seat not found")
        if seat.claimed_by_student_id != student_id:
            raise forbidden("This seat belongs to another student.")
        if seat.status != "claimed":
            raise AppError(
                "seat_unavailable",
                "This seat has already been used.",
                409,
                details={"status": seat.status},
            )
        booking = await _reserve(
            session,
            student_id=student_id,
            slot_id=slot_id,
            funding="seat",
            hold_minutes=hold_minutes,
            seat=seat,
            entitlement=await ledger.mint(
                session,
                student_id=student_id,
                source="sponsored_seat",
                source_ref_id=seat.id,
            ),
        )
        return BookingOutcome(booking=booking)

    if funding == "payment":
        if amount_paise <= 0:
            raise AppError("payment_unavailable", "Interview price is not configured.", 503)
        order = Order(
            id=uuid.uuid4(),
            student_id=student_id,
            amount_paise=amount_paise,
            currency="INR",
            receipt=f"rolefizz_{uuid.uuid4().hex[:12]}",
            status="pending",
        )
        booking = await _reserve(
            session,
            student_id=student_id,
            slot_id=slot_id,
            funding="payment",
            hold_minutes=hold_minutes,
            order=order,
        )
        return BookingOutcome(booking=booking, order=order)

    raise AppError("validation_error", "Unknown funding source", 422)


async def cancel_booking(
    session: AsyncSession,
    *,
    booking_id: uuid.UUID,
    student_id: uuid.UUID,
    reason: str = "student_cancelled",
) -> Booking:
    """Cancel a future interview and return the credit that funded it."""
    booking = await _lock_booking(session, booking_id)
    if booking is None or booking.student_id != student_id:
        raise not_found("Booking not found")
    if booking.status not in ACTIVE_STATUSES:
        raise AppError(
            "conflict",
            f"This booking is already {booking.status}.",
            409,
            details={"status": booking.status},
        )
    if booking.start_at_utc <= now_utc():
        raise AppError(
            "conflict",
            "This interview has already started and can no longer be cancelled.",
            409,
        )

    slot = await _lock_slot(session, booking.slot_id)
    booking.status = "cancelled"
    booking.cancel_reason = reason
    booking.hold_expires_at = None

    if slot is not None and slot.status in ("held", "booked"):
        slot.status = "open"
        slot.hold_expires_at = None

    if booking.entitlement_id is not None:
        entitlement = await session.get(Entitlement, booking.entitlement_id)
        if entitlement is not None and entitlement.status == "consumed":
            ledger.release(entitlement)

    if booking.seat_id is not None:
        seat = await session.get(Seat, booking.seat_id)
        if seat is not None and seat.status == "used":
            seat.status = "claimed"
            seat.used_at = None

    await _fail_pending_orders(session, booking.id)
    await session.commit()

    logger.info(
        "booking_cancelled",
        booking_id=str(booking.id),
        reason=reason,
        refunded_credit=booking.entitlement_id is not None,
    )
    return booking


# --- payment outcomes -------------------------------------------------------


async def confirm_paid_order(
    session: AsyncSession, *, order_id: uuid.UUID, source: str = "webhook"
) -> Entitlement | None:
    """Mark an order paid, mint its credit, and confirm the booking it funds.

    Idempotent by construction: minting is unique per order and confirming only
    acts on an active booking. A late capture whose hold already lapsed becomes a
    standing credit instead of a lost payment.
    """
    order = (
        await session.execute(
            select(Order)
            .where(Order.id == order_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if order is None:
        return None
    if order.status == "refunded":
        # A refund that raced ahead of the capture is a human problem, not a
        # reason to hand out a credit and then confirm an interview for free.
        logger.warning("capture_after_refund", order_id=str(order.id), source=source)
        await session.commit()
        return None

    entitlement = await ledger.mint(
        session,
        student_id=order.student_id,
        source="payment",
        source_ref_id=order.id,
    )
    order.status = "paid"

    if order.booking_id is not None:
        booking = await _lock_booking(session, order.booking_id)
        if booking is not None and booking.status in ("held", "pending_payment"):
            if entitlement.status == "available":
                slot = await _lock_slot(session, booking.slot_id)
                ledger.consume(entitlement, booking.id)
                booking.status = "confirmed"
                booking.entitlement_id = entitlement.id
                booking.hold_expires_at = None
                if slot is not None:
                    slot.status = "booked"
                    slot.hold_expires_at = None
                await _enqueue_confirmation(session, booking)
                logger.info(
                    "booking_confirmed",
                    booking_id=str(booking.id),
                    order_id=str(order.id),
                    source=source,
                )
        elif booking is not None and booking.status == "cancelled":
            logger.warning(
                "late_payment_kept_entitlement",
                booking_id=str(booking.id),
                order_id=str(order.id),
                reason=booking.cancel_reason,
            )

    await session.commit()
    return entitlement


async def expire_order(
    session: AsyncSession, *, order_id: uuid.UUID, reason: str = "payment_failed"
) -> None:
    """A failed or expired checkout frees the slot rather than parking it."""
    order = (
        await session.execute(
            select(Order)
            .where(Order.id == order_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if order is None or order.status != "pending":
        return

    order.status = "failed"
    if order.booking_id is not None:
        booking = await _lock_booking(session, order.booking_id)
        if booking is not None and booking.status in ("held", "pending_payment"):
            slot = await _lock_slot(session, booking.slot_id)
            booking.status = "cancelled"
            booking.cancel_reason = reason
            booking.hold_expires_at = None
            if slot is not None and slot.status == "held":
                slot.status = "open"
                slot.hold_expires_at = None
    await session.commit()
    logger.info("order_expired", order_id=str(order.id), reason=reason)


async def refund_order(session: AsyncSession, *, order_id: uuid.UUID) -> None:
    """Mark an order refunded and revoke the credit if it is still unspent."""
    order = (
        await session.execute(
            select(Order)
            .where(Order.id == order_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if order is None:
        return

    order.status = "refunded"
    entitlement = await ledger.by_source(session, source="payment", source_ref_id=order.id)
    if entitlement is not None:
        if entitlement.status == "available":
            ledger.revoke(entitlement)
        else:
            # Spent credit is a human decision, not something a webhook should
            # silently undo by cancelling a confirmed interview.
            logger.warning(
                "refund_on_consumed_entitlement",
                order_id=str(order.id),
                entitlement_id=str(entitlement.id),
            )
    await session.commit()


# --- reconciliation ---------------------------------------------------------


async def reconciliation(session: AsyncSession) -> dict[str, Any]:
    """The DoD query: no paid order without a credit, no funded booking without one."""
    moment = now_utc()

    paid_orders = (
        await session.execute(select(func.count()).select_from(Order).where(Order.status == "paid"))
    ).scalar_one()

    orphan_orders = (
        await session.execute(
            select(func.count())
            .select_from(Order)
            .where(
                Order.status == "paid",
                ~select(Entitlement.id)
                .where(
                    Entitlement.source == "payment",
                    Entitlement.source_ref_id == Order.id,
                )
                .exists(),
            )
        )
    ).scalar_one()

    orphan_bookings = (
        await session.execute(
            select(func.count())
            .select_from(Booking)
            .where(
                Booking.status.in_(FUNDED_STATUSES),
                Booking.entitlement_id.is_(None),
                Booking.seat_id.is_(None),
            )
        )
    ).scalar_one()

    stale_holds = (
        await session.execute(
            select(func.count())
            .select_from(Slot)
            .where(
                Slot.status == "held",
                Slot.hold_expires_at.is_not(None),
                Slot.hold_expires_at <= moment,
            )
        )
    ).scalar_one()

    return {
        "paid_orders": int(paid_orders),
        "paid_orders_without_entitlement": int(orphan_orders),
        "confirmed_bookings_without_entitlement": int(orphan_bookings),
        "expired_holds_still_open": int(stale_holds),
        "ok": int(orphan_orders) == 0 and int(orphan_bookings) == 0,
    }


# --- reads ------------------------------------------------------------------


async def _orders_by_booking(
    session: AsyncSession, booking_ids: list[uuid.UUID]
) -> dict[uuid.UUID, Order]:
    if not booking_ids:
        return {}
    orders = (
        (
            await session.execute(
                select(Order)
                .where(Order.booking_id.in_(booking_ids))
                .order_by(Order.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    latest: dict[uuid.UUID, Order] = {}
    for order in orders:
        if order.booking_id is not None:
            latest.setdefault(order.booking_id, order)
    return latest


async def booking_rows(
    session: AsyncSession,
    *,
    student_id: uuid.UUID | None = None,
    interviewer_id: uuid.UUID | None = None,
    booking_id: uuid.UUID | None = None,
    limit: int = 100,
) -> list[tuple[Booking, Slot, str | None, Order | None]]:
    """Read bookings with the slot, interviewer name, and funding order attached."""
    statement = (
        select(Booking, Slot, Profile.full_name)
        .join(Slot, Booking.slot_id == Slot.id)
        .join(Profile, Slot.interviewer_id == Profile.id)
        .order_by(Booking.start_at_utc.desc())
        .limit(limit)
    )
    if student_id is not None:
        statement = statement.where(Booking.student_id == student_id)
    if interviewer_id is not None:
        statement = statement.where(Slot.interviewer_id == interviewer_id)
    if booking_id is not None:
        statement = statement.where(Booking.id == booking_id)

    rows = (await session.execute(statement)).all()
    orders = await _orders_by_booking(session, [row[0].id for row in rows])
    return [(row[0], row[1], row[2], orders.get(row[0].id)) for row in rows]
