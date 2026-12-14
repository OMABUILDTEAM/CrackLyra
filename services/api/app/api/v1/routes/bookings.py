from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SessionDep, get_current_user, require_roles
from app.core.config import Settings
from app.core.errors import not_found
from app.core.security import CurrentUser
from app.db.models import Booking, Order, Slot
from app.schemas.resume import OrderResponse
from app.schemas.scheduling import (
    BookingCreate,
    BookingListResponse,
    BookingResponse,
    booking_view,
)
from app.services import booking as booking_service
from app.services import checkout, idempotency
from app.services.checkout import order_response

router = APIRouter(prefix="/bookings", tags=["scheduling"])

StudentUser = Annotated[CurrentUser, Depends(require_roles("student"))]
InterviewerUser = Annotated[CurrentUser, Depends(require_roles("interviewer"))]
AnyUser = Annotated[CurrentUser, Depends(get_current_user)]

BookingRow = tuple[Booking, Slot, str | None, Order | None]


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _view(
    row: BookingRow,
    *,
    payment: OrderResponse | None = None,
    settings: Settings | None = None,
) -> BookingResponse:
    booking, slot, interviewer_name, order = row
    if payment is None and order is not None and settings is not None:
        payment = order_response(
            order,
            settings,
            stub=not bool(order.razorpay_order_id)
            or (order.razorpay_order_id or "").startswith("stub_"),
        )
    return booking_view(
        booking,
        interviewer_id=slot.interviewer_id,
        interviewer_name=interviewer_name,
        order=order,
        payment=payment,
    )


async def _row(session: AsyncSession, booking_id: uuid.UUID) -> BookingRow:
    rows = await booking_service.booking_rows(session, booking_id=booking_id, limit=1)
    if not rows:
        raise not_found("Booking not found")
    return rows[0]


@router.post("", status_code=201, response_model=BookingResponse)
async def create_booking(
    request: Request,
    session: SessionDep,
    user: StudentUser,
    payload: BookingCreate,
    idempotency_key: Annotated[str | None, Header()] = None,
) -> BookingResponse | JSONResponse:
    """Hold a slot, fund it from a credit/seat, or open a payment.

    Send `Idempotency-Key` to make a retried request safe: the first response is
    stored and replayed instead of creating a second booking or order.
    """
    settings = request.app.state.settings
    key = idempotency.validate_key(idempotency_key) if idempotency_key else None
    if key is not None:
        replay = await idempotency.claim(
            session,
            student_id=user.id,
            key=key,
            payload=payload.model_dump(mode="json"),
        )
        if replay is not None:
            return JSONResponse(status_code=replay.status_code, content=replay.body)

    try:
        outcome = await booking_service.create_booking(
            session,
            student_id=user.id,
            slot_id=payload.slot_id,
            funding=payload.funding,
            hold_minutes=settings.slot_hold_minutes,
            amount_paise=settings.razorpay_amount_paise,
            seat_id=payload.seat_id,
        )
        payment = (
            await checkout.start_checkout(session, settings, outcome.order)
            if outcome.order is not None
            else None
        )
        body = _view(await _row(session, outcome.booking.id), payment=payment).model_dump(
            mode="json"
        )
    except Exception:
        if key is not None:
            await idempotency.release(session, student_id=user.id, key=key)
        raise

    if key is not None:
        await idempotency.remember(session, student_id=user.id, key=key, status_code=201, body=body)
    return JSONResponse(status_code=201, content=body)


@router.get("", response_model=BookingListResponse)
async def list_my_bookings(
    request: Request, session: SessionDep, user: StudentUser
) -> BookingListResponse:
    settings = _settings(request)
    rows = await booking_service.booking_rows(session, student_id=user.id)
    items = [_view(row, settings=settings) for row in rows]
    return BookingListResponse(items=items, count=len(items))


@router.get("/interviewer", response_model=BookingListResponse)
async def list_interviewer_bookings(
    request: Request, session: SessionDep, user: InterviewerUser
) -> BookingListResponse:
    """Interviews booked against this interviewer's slots."""
    settings = _settings(request)
    rows = await booking_service.booking_rows(session, interviewer_id=user.id)
    items = [_view(row, settings=settings) for row in rows]
    return BookingListResponse(items=items, count=len(items))


@router.get("/{booking_id}", response_model=BookingResponse)
async def get_booking(
    request: Request, session: SessionDep, user: AnyUser, booking_id: uuid.UUID
) -> BookingResponse:
    row = await _row(session, booking_id)
    booking, slot, _, _ = row
    if user.role == "student" and booking.student_id != user.id:
        raise not_found("Booking not found")
    if user.role == "interviewer" and slot.interviewer_id != user.id:
        raise not_found("Booking not found")
    if user.role not in {"student", "interviewer", "admin"}:
        raise not_found("Booking not found")
    return _view(row, settings=_settings(request))


@router.post("/{booking_id}/cancel", response_model=BookingResponse)
async def cancel_booking(
    request: Request, session: SessionDep, user: StudentUser, booking_id: uuid.UUID
) -> BookingResponse:
    """Cancel a future interview. The credit that funded it is returned."""
    booking = await booking_service.cancel_booking(
        session, booking_id=booking_id, student_id=user.id
    )
    return _view(await _row(session, booking.id), settings=_settings(request))
