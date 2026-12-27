"""Scheduling and entitlement contracts.

Times cross the wire twice on purpose: `_utc` is the canonical instant, `_ist` is
what a student reads on the booking page. Sending only one of them makes the other
side of the API guess, and guessing timezone offsets is how interviews get missed.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.core.timezones import iso_ist, iso_utc
from app.schemas.resume import OrderResponse

Funding = Literal["entitlement", "payment", "seat"]


class SlotCreate(BaseModel):
    start_at: datetime
    end_at: datetime
    # Optional: an interviewer may publish the same window for many days, but one
    # slot is one window. Kept explicit so the request reads unambiguously.
    timezone: str = "Asia/Kolkata"

    @model_validator(mode="after")
    def _check_order(self) -> SlotCreate:
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class SlotUpdate(BaseModel):
    start_at: datetime | None = None
    end_at: datetime | None = None


class SlotResponse(BaseModel):
    id: str
    interviewer_id: str
    interviewer_name: str | None = None
    status: str
    start_at_utc: str
    end_at_utc: str
    start_at_ist: str
    end_at_ist: str
    duration_minutes: int
    hold_expires_at: str | None = None

    @property
    def is_bookable(self) -> bool:
        return self.status == "open"


class SlotListResponse(BaseModel):
    items: list[SlotResponse]
    count: int


class BookingCreate(BaseModel):
    slot_id: UUID
    funding: Funding = "payment"
    seat_id: UUID | None = None

    @model_validator(mode="after")
    def _check_seat(self) -> BookingCreate:
        if self.funding == "seat" and self.seat_id is None:
            raise ValueError("seat_id is required when funding is 'seat'")
        if self.funding != "seat" and self.seat_id is not None:
            raise ValueError("seat_id is only valid when funding is 'seat'")
        return self


class BookingResponse(BaseModel):
    id: str
    slot_id: str
    student_id: str
    interviewer_id: str
    status: str
    funding: str
    entitlement_id: str | None = None
    seat_id: str | None = None
    order_id: str | None = None
    start_at_utc: str
    end_at_utc: str
    start_at_ist: str
    end_at_ist: str
    hold_expires_at: str | None = None
    cancel_reason: str | None = None
    created_at: str
    payment: OrderResponse | None = None


class BookingListResponse(BaseModel):
    items: list[BookingResponse]
    count: int


class EntitlementItem(BaseModel):
    id: str
    source: str
    status: str
    consumed_booking_id: str | None = None
    created_at: str


class EntitlementSummary(BaseModel):
    """What the frontend needs to decide between "book" and "pay then book"."""

    available: int
    items: list[EntitlementItem] = Field(default_factory=list)


class ReconciliationResponse(BaseModel):
    """DoD query: a paid order must always own exactly one entitlement."""

    paid_orders_without_entitlement: int
    confirmed_bookings_without_entitlement: int
    expired_holds_still_open: int
    paid_orders: int
    ok: bool


def slot_view(slot: Any, interviewer_name: str | None = None) -> SlotResponse:
    """Serialise a slot with both canonical UTC and the IST the student reads."""
    return SlotResponse(
        id=str(slot.id),
        interviewer_id=str(slot.interviewer_id),
        interviewer_name=interviewer_name,
        status=slot.status,
        start_at_utc=iso_utc(slot.start_at_utc),
        end_at_utc=iso_utc(slot.end_at_utc),
        start_at_ist=iso_ist(slot.start_at_utc),
        end_at_ist=iso_ist(slot.end_at_utc),
        duration_minutes=int((slot.end_at_utc - slot.start_at_utc).total_seconds() // 60),
        hold_expires_at=iso_utc(slot.hold_expires_at) if slot.hold_expires_at else None,
    )


def booking_view(
    booking: Any,
    *,
    interviewer_id: Any,
    interviewer_name: str | None = None,
    order: Any | None = None,
    payment: OrderResponse | None = None,
) -> BookingResponse:
    """Serialise a booking.

    `funding` is derived rather than stored: a booking funded by a seat carries a
    seat, a booking funded by a payment is linked to its order, and the rest were
    paid for from an existing credit.
    """
    if booking.seat_id is not None:
        funding = "seat"
    elif order is not None and order.booking_id == booking.id:
        funding = "payment"
    else:
        funding = "entitlement"

    return BookingResponse(
        id=str(booking.id),
        slot_id=str(booking.slot_id),
        student_id=str(booking.student_id),
        interviewer_id=str(interviewer_id),
        status=booking.status,
        funding=funding,
        entitlement_id=str(booking.entitlement_id) if booking.entitlement_id else None,
        seat_id=str(booking.seat_id) if booking.seat_id else None,
        order_id=str(order.id) if order is not None else None,
        start_at_utc=iso_utc(booking.start_at_utc),
        end_at_utc=iso_utc(booking.end_at_utc),
        start_at_ist=iso_ist(booking.start_at_utc),
        end_at_ist=iso_ist(booking.end_at_utc),
        hold_expires_at=iso_utc(booking.hold_expires_at) if booking.hold_expires_at else None,
        cancel_reason=booking.cancel_reason,
        created_at=iso_utc(booking.created_at),
        payment=payment,
    )
