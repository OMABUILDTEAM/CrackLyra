"""Checkout: turn a pending order into a Razorpay checkout (or a local stub).

The order row is written inside the booking transaction, so a hold always has an
amount attached. Creating the remote Razorpay order happens after that commit: if
the provider is down the hold is released rather than left parked, and the student
sees a 502 instead of an unusable "pending" payment.
"""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import AppError
from app.core.logging import get_logger
from app.db.models import Order
from app.schemas.resume import OrderResponse
from app.services import booking as booking_service
from app.services.razorpay import RazorpayClient, RazorpayError

logger = get_logger(__name__)


def order_response(order: Order, settings: Settings, *, stub: bool) -> OrderResponse:
    return OrderResponse(
        order_id=str(order.id),
        razorpay_order_id=order.razorpay_order_id,
        key_id=None if stub else settings.razorpay_key_id,
        amount_paise=order.amount_paise,
        currency=order.currency,
        status=order.status,
        stub=stub,
    )


async def start_checkout(session: AsyncSession, settings: Settings, order: Order) -> OrderResponse:
    """Attach a Razorpay order id, or a clearly-labelled local stub id."""
    stub = not settings.razorpay_enabled
    if stub:
        order.razorpay_order_id = f"stub_{order.id.hex[:16]}"
        await session.commit()
        return order_response(order, settings, stub=True)

    client = RazorpayClient(settings)
    try:
        created = await client.create_order(
            amount_paise=order.amount_paise,
            receipt=order.receipt or "",
            notes={"order_id": str(order.id), "student_id": str(order.student_id)},
        )
    except RazorpayError as exc:
        # The hold exists but cannot be paid for; free the slot now instead of
        # making the student wait ten minutes for the reaper.
        await booking_service.expire_order(
            session,
            order_id=order.id,
            reason="checkout_unavailable",
        )
        raise AppError("payment_unavailable", "Could not start checkout.", 502) from exc

    order.razorpay_order_id = created["razorpay_order_id"]
    await session.commit()
    return order_response(order, settings, stub=False)
