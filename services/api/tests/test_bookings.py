"""Phase 3: availability, the booking state machine, idempotency, and money.

Each test starts from an empty scheduling/commerce state, so assertions about
"exactly one winner" and "exactly one credit" are about what the code did, not
about leftovers from an earlier test.
"""

from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import asyncpg
import pytest
from httpx import AsyncClient

from app.core.config import Settings
from tests import helpers

WEBHOOK_SECRET = "whsec_booking_tests"
KEY_SECRET = "rzp_test_secret"


def _future(hours: int = 72) -> datetime:
    return (datetime.now(UTC) + timedelta(hours=hours)).replace(microsecond=0)


async def _exec(*statements: tuple[str, tuple[object, ...]]) -> None:
    conn = await asyncpg.connect(helpers.raw_database_url())
    try:
        for sql, params in statements:
            await conn.execute(sql, *params)
    finally:
        await conn.close()


async def _fetchval(sql: str, *params: object) -> object:
    conn = await asyncpg.connect(helpers.raw_database_url())
    try:
        return await conn.fetchval(sql, *params)
    finally:
        await conn.close()


@pytest.fixture(autouse=True)
async def clean_scheduling(database: str) -> AsyncIterator[None]:
    async def wipe() -> None:
        await _exec(
            ("DELETE FROM payment_events", ()),
            ("DELETE FROM orders", ()),
            ("DELETE FROM outbox", ()),
            ("DELETE FROM bookings", ()),
            ("DELETE FROM entitlements", ()),
            ("DELETE FROM slots", ()),
            ("DELETE FROM idempotency_keys", ()),
            ("DELETE FROM seats", ()),
            ("DELETE FROM cohorts", ()),
        )

    await wipe()
    yield
    await wipe()


async def _create_slot(
    client: AsyncClient,
    *,
    start: datetime | None = None,
    end: datetime | None = None,
    interviewer: uuid.UUID = helpers.INTERVIEWER_ID,
) -> dict[str, object]:
    start = start or _future()
    end = end or start + timedelta(hours=1)
    response = await client.post(
        "/api/v1/slots",
        json={"start_at": start.isoformat(), "end_at": end.isoformat()},
        headers=helpers.auth_header(interviewer),
    )
    assert response.status_code == 201, response.text
    return response.json()


async def _grant_entitlement(student_id: uuid.UUID = helpers.STUDENT_ID) -> uuid.UUID:
    entitlement_id = uuid.uuid4()
    await _exec(
        (
            "INSERT INTO entitlements (id, student_id, source, source_ref_id) "
            "VALUES ($1, $2, 'retry', $3)",
            (entitlement_id, student_id, uuid.uuid4()),
        )
    )
    return entitlement_id


async def _claimed_seat() -> uuid.UUID:
    seat_id = uuid.uuid4()
    cohort_id = uuid.uuid4()
    await _exec(
        (
            "INSERT INTO cohorts (id, college_id, name) VALUES ($1, $2, $3)",
            (cohort_id, helpers.COLLEGE_ID, f"Test Cohort {cohort_id.hex[:8]}"),
        ),
        (
            "INSERT INTO seats "
            "(id, cohort_id, invite_code_hash, status, claimed_by_student_id, claimed_at) "
            "VALUES ($1, $2, $3, 'claimed', $4, now())",
            (seat_id, cohort_id, f"hash-{seat_id.hex}", helpers.STUDENT_ID),
        ),
    )
    return seat_id


# --- availability -----------------------------------------------------------


async def test_interviewer_creates_and_lists_a_slot(client: AsyncClient) -> None:
    start = _future()
    created = await _create_slot(client, start=start, end=start + timedelta(minutes=45))

    assert created["status"] == "open"
    assert created["interviewer_name"] == "Arjun Mehta"
    assert created["duration_minutes"] == 45
    assert created["start_at_ist"].endswith("+05:30")
    assert created["start_at_utc"].endswith("+00:00")

    listed = await client.get("/api/v1/slots", headers=helpers.auth_header(helpers.STUDENT_ID))
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()["items"]] == [created["id"]]


async def test_overlapping_slot_is_rejected(client: AsyncClient) -> None:
    start = _future(96)
    await _create_slot(client, start=start, end=start + timedelta(hours=1))

    response = await client.post(
        "/api/v1/slots",
        json={
            "start_at": (start + timedelta(minutes=30)).isoformat(),
            "end_at": (start + timedelta(minutes=90)).isoformat(),
        },
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "slot_overlap"


async def test_slot_requires_an_interviewer(client: AsyncClient) -> None:
    start = _future()
    response = await client.post(
        "/api/v1/slots",
        json={
            "start_at": start.isoformat(),
            "end_at": (start + timedelta(hours=1)).isoformat(),
        },
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert response.status_code == 403


async def test_naive_start_time_is_rejected(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/slots",
        json={"start_at": "2030-01-01T10:00:00", "end_at": "2030-01-01T11:00:00"},
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


async def test_slot_update_and_cancel(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    start = _future(120)

    updated = await client.patch(
        f"/api/v1/slots/{slot['id']}",
        json={"start_at": start.isoformat(), "end_at": (start + timedelta(hours=2)).isoformat()},
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["duration_minutes"] == 120

    cancelled = await client.delete(
        f"/api/v1/slots/{slot['id']}",
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    again = await client.delete(
        f"/api/v1/slots/{slot['id']}",
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert again.status_code == 200  # cancelling twice is not an error

    booked = await client.get("/api/v1/slots", headers=helpers.auth_header(helpers.STUDENT_ID))
    assert booked.json()["items"] == []


async def test_another_interviewer_cannot_edit_your_slot(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    response = await client.delete(
        f"/api/v1/slots/{slot['id']}",
        headers=helpers.auth_header(helpers.ADMIN_ID),
    )
    assert response.status_code == 403


# --- entitlement-funded booking --------------------------------------------


async def test_booking_with_a_credit_confirms_immediately(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    await _grant_entitlement()

    response = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "entitlement"},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "confirmed"
    assert body["funding"] == "entitlement"
    assert body["payment"] is None
    assert body["interviewer_id"] == str(helpers.INTERVIEWER_ID)

    summary = await client.get(
        "/api/v1/entitlements", headers=helpers.auth_header(helpers.STUDENT_ID)
    )
    assert summary.json()["available"] == 0
    assert summary.json()["items"][0]["status"] == "consumed"


async def test_booking_without_a_credit_is_rejected(client: AsyncClient) -> None:
    slot = await _create_slot(client)

    response = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "entitlement"},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "entitlement_unavailable"


async def test_booking_requires_a_student(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/bookings",
        json={"slot_id": str(uuid.uuid4())},
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert response.status_code == 403


async def test_seat_funding_confirms_and_burns_the_seat(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    seat_id = await _claimed_seat()

    response = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "seat", "seat_id": str(seat_id)},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "confirmed"
    assert body["funding"] == "seat"
    assert body["seat_id"] == str(seat_id)

    assert await _fetchval("SELECT status FROM seats WHERE id = $1", seat_id) == "used"
    summary = await client.get(
        "/api/v1/entitlements", headers=helpers.auth_header(helpers.STUDENT_ID)
    )
    assert summary.json()["items"][0]["source"] == "sponsored_seat"


# --- payment-funded booking -------------------------------------------------


async def test_payment_holds_the_slot_until_capture(client: AsyncClient) -> None:
    slot = await _create_slot(client)

    created = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "payment"},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert created.status_code == 201, created.text
    booking = created.json()
    assert booking["status"] == "pending_payment"
    assert booking["funding"] == "payment"
    assert booking["payment"]["stub"] is True
    assert booking["hold_expires_at"] is not None

    # A held slot is not bookable.
    listed = await client.get("/api/v1/slots", headers=helpers.auth_header(helpers.STUDENT_ID))
    assert listed.json()["items"] == []

    captured = await client.post(
        f"/api/v1/payments/orders/{booking['payment']['order_id']}/simulate-capture",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert captured.status_code == 200, captured.text
    assert captured.json()["booking_status"] == "confirmed"

    fetched = await client.get(
        f"/api/v1/bookings/{booking['id']}",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert fetched.json()["status"] == "confirmed"

    summary = await client.get(
        "/api/v1/entitlements", headers=helpers.auth_header(helpers.STUDENT_ID)
    )
    assert summary.json()["available"] == 0


async def test_concurrent_bookings_have_exactly_one_winner(client: AsyncClient) -> None:
    slot = await _create_slot(client)

    async def attempt() -> int:
        response = await client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
        return response.status_code

    statuses = sorted(await asyncio.gather(attempt(), attempt()))

    assert statuses == [201, 409]
    assert (
        await _fetchval(
            "SELECT count(*) FROM bookings WHERE slot_id = $1", uuid.UUID(str(slot["id"]))
        )
        == 1
    )


async def test_cancelling_returns_the_credit_and_reopens_the_slot(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    await _grant_entitlement()
    booking = (
        await client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "entitlement"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
    ).json()

    cancelled = await client.post(
        f"/api/v1/bookings/{booking['id']}/cancel",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )

    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"
    summary = await client.get(
        "/api/v1/entitlements", headers=helpers.auth_header(helpers.STUDENT_ID)
    )
    assert summary.json()["available"] == 1
    listed = await client.get("/api/v1/slots", headers=helpers.auth_header(helpers.STUDENT_ID))
    assert [item["id"] for item in listed.json()["items"]] == [slot["id"]]


async def test_lapsed_hold_is_reaped_and_the_order_fails(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    booking = (
        await client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
    ).json()
    slot_id = uuid.UUID(str(slot["id"]))
    booking_id = uuid.UUID(str(booking["id"]))

    await _exec(
        (
            "UPDATE slots SET hold_expires_at = now() - interval '1 minute' WHERE id = $1",
            (slot_id,),
        ),
        (
            "UPDATE bookings SET hold_expires_at = now() - interval '1 minute' WHERE id = $1",
            (booking_id,),
        ),
    )

    reaped = await client.post(
        "/api/v1/admin/maintenance/expire-holds",
        headers=helpers.auth_header(helpers.ADMIN_ID),
    )
    assert reaped.status_code == 200
    assert reaped.json()["released"] == 1

    fetched = await client.get(
        f"/api/v1/bookings/{booking_id}",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert fetched.json()["status"] == "cancelled"
    assert fetched.json()["cancel_reason"] == "hold_expired"
    assert await _fetchval("SELECT status FROM slots WHERE id = $1", slot_id) == "open"
    assert (
        await _fetchval("SELECT status FROM orders WHERE booking_id = $1", booking_id) == "failed"
    )


async def test_reconciliation_reports_no_orphans(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    booking = (
        await client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
    ).json()
    await client.post(
        f"/api/v1/payments/orders/{booking['payment']['order_id']}/simulate-capture",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )

    response = await client.get(
        "/api/v1/admin/reconciliation",
        headers=helpers.auth_header(helpers.ADMIN_ID),
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["paid_orders"] == 1
    assert body["paid_orders_without_entitlement"] == 0
    assert body["confirmed_bookings_without_entitlement"] == 0
    assert body["ok"] is True


# --- idempotency ------------------------------------------------------------


async def test_idempotency_key_replays_the_same_booking(client: AsyncClient) -> None:
    slot = await _create_slot(client)
    headers = {**helpers.auth_header(helpers.STUDENT_ID), "Idempotency-Key": "book-once"}
    payload = {"slot_id": slot["id"], "funding": "payment"}

    first = await client.post("/api/v1/bookings", json=payload, headers=headers)
    second = await client.post("/api/v1/bookings", json=payload, headers=headers)

    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    assert first.json()["id"] == second.json()["id"]
    assert (
        await _fetchval("SELECT count(*) FROM bookings WHERE student_id = $1", helpers.STUDENT_ID)
        == 1
    )


async def test_idempotency_key_rejects_a_different_payload(client: AsyncClient) -> None:
    first_slot = await _create_slot(client, start=_future(200))
    second_slot = await _create_slot(client, start=_future(300))
    headers = {**helpers.auth_header(helpers.STUDENT_ID), "Idempotency-Key": "book-mismatch"}

    first = await client.post(
        "/api/v1/bookings",
        json={"slot_id": first_slot["id"], "funding": "payment"},
        headers=headers,
    )
    assert first.status_code == 201, first.text

    second = await client.post(
        "/api/v1/bookings",
        json={"slot_id": second_slot["id"], "funding": "payment"},
        headers=headers,
    )

    assert second.status_code == 409
    assert second.json()["error"]["code"] == "conflict"


# --- Razorpay booking webhooks ---------------------------------------------


@pytest.fixture
async def paid_client(
    settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[AsyncClient]:
    """An app with Razorpay configured and the outbound order call stubbed."""
    from httpx import ASGITransport

    from app.factory import create_app
    from app.services import razorpay

    async def fake_create_order(self, *, amount_paise, receipt, notes=None):  # type: ignore[no-untyped-def]
        return {
            "razorpay_order_id": f"order_test_{receipt[-12:]}",
            "key_id": self.key_id,
        }

    monkeypatch.setattr(razorpay.RazorpayClient, "create_order", fake_create_order, raising=True)
    configured = settings.model_copy(
        update={
            "razorpay_key_id": "rzp_test_key",
            "razorpay_key_secret": KEY_SECRET,
            "razorpay_webhook_secret": WEBHOOK_SECRET,
        }
    )
    app = create_app(configured)
    async with app.router.lifespan_context(app):  # type: ignore[attr-defined]
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://testserver") as http:
            yield http


def _capture_body(
    event_id: str,
    *,
    order_ref: str,
    payment_id: str,
    amount: int = 49900,
    currency: str = "INR",
) -> bytes:
    return json.dumps(
        {
            "id": event_id,
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": payment_id,
                        "order_id": order_ref,
                        "amount": amount,
                        "currency": currency,
                    }
                }
            },
        }
    ).encode()


async def _post_webhook(client: AsyncClient, body: bytes) -> dict[str, object]:
    from app.services.razorpay import sign_webhook

    response = await client.post(
        "/api/v1/payments/webhook",
        content=body,
        headers={"X-Razorpay-Signature": sign_webhook(WEBHOOK_SECRET, body)},
    )
    assert response.status_code == 200, response.text
    return response.json()


async def test_webhook_capture_confirms_the_booking(paid_client: AsyncClient) -> None:
    slot = await _create_slot(paid_client)
    booking = (
        await paid_client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
    ).json()

    body = _capture_body(
        "evt_booking_capture",
        order_ref=booking["payment"]["razorpay_order_id"],
        payment_id="pay_booking_1",
    )
    result = await _post_webhook(paid_client, body)
    assert result["status"] == "captured"

    fetched = await paid_client.get(
        f"/api/v1/bookings/{booking['id']}",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert fetched.json()["status"] == "confirmed"

    # Replaying the same event must not mint a second credit or charge twice.
    await _post_webhook(paid_client, body)
    assert (
        await _fetchval(
            "SELECT count(*) FROM entitlements WHERE student_id = $1", helpers.STUDENT_ID
        )
        == 1
    )


async def test_webhook_amount_mismatch_does_not_confirm(paid_client: AsyncClient) -> None:
    slot = await _create_slot(paid_client)
    booking = (
        await paid_client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
    ).json()

    body = _capture_body(
        "evt_amount_mismatch",
        order_ref=booking["payment"]["razorpay_order_id"],
        payment_id="pay_cheap",
        amount=1,
    )
    result = await _post_webhook(paid_client, body)
    assert result["status"] == "amount_mismatch"

    fetched = await paid_client.get(
        f"/api/v1/bookings/{booking['id']}",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert fetched.json()["status"] == "pending_payment"
    assert await _fetchval("SELECT count(*) FROM entitlements") == 0


async def test_webhook_failure_releases_the_hold(paid_client: AsyncClient) -> None:
    slot = await _create_slot(paid_client)
    booking = (
        await paid_client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=helpers.auth_header(helpers.STUDENT_ID),
        )
    ).json()

    body = json.dumps(
        {
            "id": "evt_booking_failed",
            "event": "payment.failed",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_failed_1",
                        "order_id": booking["payment"]["razorpay_order_id"],
                        "amount": 49900,
                        "currency": "INR",
                    }
                }
            },
        }
    ).encode()
    result = await _post_webhook(paid_client, body)
    assert result["status"] == "failed"

    fetched = await paid_client.get(
        f"/api/v1/bookings/{booking['id']}",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert fetched.json()["status"] == "cancelled"
    assert (
        await _fetchval("SELECT status FROM slots WHERE id = $1", uuid.UUID(str(slot["id"])))
        == "open"
    )


async def test_refund_revokes_an_unspent_credit(paid_client: AsyncClient) -> None:
    order = (
        await paid_client.post(
            "/api/v1/payments/orders", headers=helpers.auth_header(helpers.STUDENT_ID)
        )
    ).json()

    capture = _capture_body(
        "evt_standalone_capture",
        order_ref=order["razorpay_order_id"],
        payment_id="pay_standalone",
    )
    assert (await _post_webhook(paid_client, capture))["status"] == "captured"

    refund = json.dumps(
        {
            "id": "evt_standalone_refund",
            "event": "refund.processed",
            "payload": {
                "refund": {
                    "entity": {
                        "id": "rfnd_1",
                        "payment_id": "pay_standalone",
                        "amount": 49900,
                    }
                }
            },
        }
    ).encode()
    assert (await _post_webhook(paid_client, refund))["status"] == "refunded"

    assert (
        await _fetchval("SELECT status FROM orders WHERE id = $1", uuid.UUID(order["order_id"]))
        == "refunded"
    )
    assert await _fetchval("SELECT status FROM entitlements") == "revoked"
