from __future__ import annotations

import json
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SessionDep, require_roles
from app.core.config import Settings
from app.core.errors import AppError, not_found
from app.core.logging import get_logger
from app.core.security import CurrentUser
from app.db.models import Booking, Order, PaymentEvent
from app.schemas.resume import OrderResponse, PaymentVerifyRequest, PaymentVerifyResponse
from app.services import booking as booking_service
from app.services import idempotency
from app.services.checkout import order_response
from app.services.razorpay import RazorpayClient, RazorpayError

router = APIRouter(prefix="/payments", tags=["payments"])
logger = get_logger(__name__)

StudentUser = Annotated[CurrentUser, Depends(require_roles("student"))]

CAPTURE_EVENTS = {"payment.captured", "order.paid"}
FAILURE_EVENTS = {"payment.failed", "order.expired"}
REFUND_EVENTS = {"refund.processed", "payment.refunded"}


def _settings(request: Request) -> Settings:
    return request.app.state.settings


@router.post("/orders", status_code=201, response_model=OrderResponse)
async def create_order(
    request: Request,
    session: SessionDep,
    user: StudentUser,
    idempotency_key: Annotated[str | None, Header()] = None,
) -> OrderResponse:
    """Buy one interview credit (a standalone order, not tied to a booking).

    Without Razorpay keys the endpoint returns a clearly labelled stub so the
    frontend can build the checkout flow locally.
    """
    settings = _settings(request)
    key = idempotency.validate_key(idempotency_key) if idempotency_key else None
    order = Order(
        id=uuid.uuid4(),
        student_id=user.id,
        amount_paise=settings.razorpay_amount_paise,
        currency="INR",
        status="pending",
        receipt=f"rolefizz_{uuid.uuid4().hex[:12]}",
    )
    if key is not None:
        replay = await idempotency.claim(
            session, student_id=user.id, key=key, payload={"kind": "credit_order"}
        )
        if replay is not None:
            return OrderResponse.model_validate(replay.body)

    if not settings.razorpay_enabled:
        order.razorpay_order_id = f"stub_{order.id.hex[:16]}"
        session.add(order)
        await session.commit()
        response = order_response(order, settings, stub=True)
    else:
        client = RazorpayClient(settings)
        try:
            created = await client.create_order(
                amount_paise=order.amount_paise,
                receipt=order.receipt or "",
                notes={"student_id": str(user.id), "order_id": str(order.id)},
            )
        except RazorpayError as exc:
            if key is not None:
                await idempotency.release(session, student_id=user.id, key=key)
            raise AppError("payment_unavailable", "Could not start checkout.", 502) from exc
        order.razorpay_order_id = created["razorpay_order_id"]
        session.add(order)
        await session.commit()
        response = order_response(order, settings, stub=False)

    if key is not None:
        await idempotency.remember(
            session,
            student_id=user.id,
            key=key,
            status_code=201,
            body=response.model_dump(mode="json"),
        )
    return response


@router.get("/orders/{order_id}", response_model=OrderResponse)
async def get_order(
    request: Request, session: SessionDep, user: StudentUser, order_id: uuid.UUID
) -> OrderResponse:
    settings = _settings(request)
    order = await session.get(Order, order_id)
    if order is None or order.student_id != user.id:
        raise not_found("Order not found")
    return order_response(order, settings, stub=not settings.razorpay_enabled)


@router.post("/verify", response_model=PaymentVerifyResponse)
async def verify_payment(
    request: Request, session: SessionDep, user: StudentUser, payload: PaymentVerifyRequest
) -> PaymentVerifyResponse:
    """Verify the checkout signature, then mark the order paid and fund its booking."""
    settings = _settings(request)
    try:
        order_id = uuid.UUID(payload.order_id)
    except ValueError as exc:
        raise AppError("validation_error", "Invalid order id", 422) from exc

    order = await session.get(Order, order_id)
    if order is None or order.student_id != user.id:
        raise not_found("Order not found")

    if not settings.razorpay_enabled:
        raise AppError(
            "payment_unavailable", "Razorpay is not configured in this environment.", 503
        )
    if order.razorpay_order_id != payload.razorpay_order_id:
        raise AppError(
            "payment_mismatch",
            "The payment does not belong to this order.",
            400,
        )

    client = RazorpayClient(settings)
    verified = client.verify_payment_signature(
        razorpay_order_id=payload.razorpay_order_id,
        razorpay_payment_id=payload.razorpay_payment_id,
        razorpay_signature=payload.razorpay_signature,
    )
    if not verified:
        raise AppError("payment_invalid", "Payment signature could not be verified.", 400)

    order.razorpay_payment_id = payload.razorpay_payment_id
    await session.flush()
    await booking_service.confirm_paid_order(session, order_id=order.id, source="checkout")
    return PaymentVerifyResponse(order_id=str(order.id), status=order.status, verified=True)


@router.post("/orders/{order_id}/simulate-capture")
async def simulate_capture(
    request: Request, session: SessionDep, user: StudentUser, order_id: uuid.UUID
) -> dict[str, str | None]:
    """Local/test only: pretend Razorpay captured this order.

    Exists so the demo and smoke test can drive the full state machine without
    real keys. It is unreachable whenever Razorpay is configured or the runtime is
    staging/production.
    """
    settings = _settings(request)
    if settings.app_env not in {"local", "test"} or settings.razorpay_enabled:
        raise not_found("Order not found")

    order = await session.get(Order, order_id)
    if order is None or order.student_id != user.id:
        raise not_found("Order not found")

    await booking_service.confirm_paid_order(session, order_id=order.id, source="simulate_capture")
    booking_status: str | None = None
    if order.booking_id is not None:
        booking = await session.get(Booking, order.booking_id)
        booking_status = booking.status if booking is not None else None
    return {
        "order_id": str(order.id),
        "order_status": order.status,
        "booking_status": booking_status,
    }


@router.post("/webhook", status_code=200)
async def razorpay_webhook(
    request: Request,
    session: SessionDep,
    x_razorpay_signature: Annotated[str | None, Header()] = None,
) -> dict[str, str]:
    """HMAC-verified webhook. Insert-first so replays are no-ops."""
    settings = _settings(request)
    body = await request.body()

    if not settings.razorpay_webhook_secret:
        raise AppError("webhook_invalid", "Webhook secret is not configured.", 503)
    if not x_razorpay_signature:
        raise AppError("webhook_invalid", "Missing signature header.", 400)

    client = RazorpayClient(settings)
    if not client.verify_webhook(body, x_razorpay_signature):
        raise AppError("webhook_invalid", "Signature verification failed.", 400)

    payload: dict[str, Any] = await _json_body(body)
    event_id = str(payload.get("id") or payload.get("event_id") or "")
    event_type = str(payload.get("event") or "unknown")
    if not event_id:
        raise AppError("webhook_invalid", "Webhook payload has no event id.", 400)

    order = await _resolve_order(session, payload)
    claimed = (
        await session.execute(
            pg_insert(PaymentEvent)
            .values(
                razorpay_event_id=event_id,
                event_type=event_type,
                order_id=order.id if order is not None else None,
                payload=payload,
                signature_verified=True,
            )
            .on_conflict_do_nothing(index_elements=["razorpay_event_id"])
            .returning(PaymentEvent.razorpay_event_id)
        )
    ).scalar_one_or_none()
    if claimed is None:
        await session.rollback()
        return {"status": "duplicate", "event_id": event_id}

    outcome = "recorded"
    if order is None:
        await session.commit()
    elif event_type in CAPTURE_EVENTS:
        payment_entity = _entity(payload, "payment")
        payment_id = payment_entity.get("id") if isinstance(payment_entity, dict) else None
        if isinstance(payment_id, str):
            order.razorpay_payment_id = payment_id
            await session.flush()

        amount, currency = _amount_and_currency(payload)
        mismatch = (amount is not None and amount != order.amount_paise) or (
            currency is not None and currency != order.currency
        )
        if mismatch:
            outcome = "amount_mismatch"
            logger.warning(
                "payment_amount_mismatch",
                order_id=str(order.id),
                expected_paise=order.amount_paise,
                received_paise=amount,
                currency=currency,
            )
            await session.commit()
        else:
            entitlement = await booking_service.confirm_paid_order(
                session, order_id=order.id, source="webhook"
            )
            outcome = "captured" if entitlement is not None else "ignored"
    elif event_type in FAILURE_EVENTS:
        await booking_service.expire_order(session, order_id=order.id)
        outcome = "failed"
    elif event_type in REFUND_EVENTS:
        await booking_service.refund_order(session, order_id=order.id)
        outcome = "refunded"
    else:
        await session.commit()

    return {"status": outcome, "event_id": event_id}


async def _resolve_order(session: AsyncSession, payload: dict[str, Any]) -> Order | None:
    reference = _order_reference(payload)
    if reference:
        order = (
            await session.execute(select(Order).where(Order.razorpay_order_id == reference))
        ).scalar_one_or_none()
        if order is not None:
            return order

    payment_id = _refund_payment_id(payload) or _payment_id(payload)
    if payment_id:
        return (
            await session.execute(select(Order).where(Order.razorpay_payment_id == payment_id))
        ).scalar_one_or_none()
    return None


def _entity(payload: dict[str, Any], kind: str) -> dict[str, Any] | None:
    block = payload.get("payload")
    if not isinstance(block, dict):
        return None
    container = block.get(kind)
    if not isinstance(container, dict):
        return None
    entity = container.get("entity")
    return entity if isinstance(entity, dict) else None


def _order_reference(payload: dict[str, Any]) -> str | None:
    payment = _entity(payload, "payment")
    if payment is not None and isinstance(payment.get("order_id"), str):
        return payment["order_id"]
    order = _entity(payload, "order")
    if order is not None and isinstance(order.get("id"), str):
        return order["id"]
    return None


def _payment_id(payload: dict[str, Any]) -> str | None:
    payment = _entity(payload, "payment")
    if payment is not None and isinstance(payment.get("id"), str):
        return payment["id"]
    return None


def _refund_payment_id(payload: dict[str, Any]) -> str | None:
    refund = _entity(payload, "refund")
    if refund is not None and isinstance(refund.get("payment_id"), str):
        return refund["payment_id"]
    return None


def _amount_and_currency(payload: dict[str, Any]) -> tuple[int | None, str | None]:
    for kind in ("payment", "order"):
        entity = _entity(payload, kind)
        if entity is not None:
            amount = entity.get("amount")
            currency = entity.get("currency")
            return (
                amount if isinstance(amount, int) else None,
                currency if isinstance(currency, str) else None,
            )
    return None, None


async def _json_body(body: bytes) -> dict[str, Any]:
    try:
        parsed = json.loads(body or b"{}")
    except json.JSONDecodeError as exc:
        raise AppError("webhook_invalid", "Webhook body is not valid JSON.", 400) from exc
    if not isinstance(parsed, dict):
        raise AppError("webhook_invalid", "Webhook body must be an object.", 400)
    return parsed
