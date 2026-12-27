"""Phase 4: interview rooms, consent, technical events, and Daily webhooks."""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import asyncpg
import pytest
from httpx import AsyncClient

from app.core.config import Settings
from tests import helpers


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
async def clean_interviews(database: str) -> AsyncIterator[None]:
    async def wipe() -> None:
        await _exec(
            ("DELETE FROM attendance_events", ()),
            ("DELETE FROM technical_events", ()),
            ("DELETE FROM consent_records", ()),
            ("DELETE FROM interview_rooms", ()),
            ("DELETE FROM outbox", ()),
            ("DELETE FROM payment_events", ()),
            ("DELETE FROM orders", ()),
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


async def _grant_entitlement(student_id: uuid.UUID = helpers.STUDENT_ID) -> None:
    await _exec(
        (
            "INSERT INTO entitlements (id, student_id, source, source_ref_id) "
            "VALUES ($1, $2, 'retry', $3)",
            (uuid.uuid4(), student_id, uuid.uuid4()),
        )
    )


async def _confirmed_booking(
    client: AsyncClient,
    *,
    start_offset_minutes: int = -5,
    duration_minutes: int = 40,
    funding: str = "entitlement",
) -> dict[str, object]:
    now = datetime.now(UTC).replace(microsecond=0)
    start = now + timedelta(minutes=start_offset_minutes)
    end = start + timedelta(minutes=duration_minutes)
    slot_response = await client.post(
        "/api/v1/slots",
        json={"start_at": start.isoformat(), "end_at": end.isoformat()},
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert slot_response.status_code == 201, slot_response.text
    slot = slot_response.json()

    if funding == "entitlement":
        await _grant_entitlement()
    booking_response = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": funding},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert booking_response.status_code == 201, booking_response.text
    return booking_response.json()


async def test_join_requires_consent_and_is_time_boxed(client: AsyncClient) -> None:
    early = await _confirmed_booking(client, start_offset_minutes=180, duration_minutes=45)
    early_student = helpers.auth_header(helpers.STUDENT_ID)
    consent = await client.post(
        f"/api/v1/interviews/{early['id']}/consent", json={}, headers=early_student
    )
    assert consent.status_code == 201, consent.text
    too_early = await client.post(f"/api/v1/interviews/{early['id']}/join", headers=early_student)
    assert too_early.status_code == 409
    assert too_early.json()["error"]["code"] == "room_not_open"

    booking = await _confirmed_booking(client)
    student = helpers.auth_header(helpers.STUDENT_ID)
    interviewer = helpers.auth_header(helpers.INTERVIEWER_ID)

    no_consent = await client.post(f"/api/v1/interviews/{booking['id']}/join", headers=student)
    assert no_consent.status_code == 409
    assert no_consent.json()["error"]["code"] == "consent_required"

    consent = await client.post(
        f"/api/v1/interviews/{booking['id']}/consent", json={}, headers=student
    )
    assert consent.status_code == 201
    assert consent.json()["kind"] == "no_recording"

    joined = await client.post(f"/api/v1/interviews/{booking['id']}/join", headers=student)
    assert joined.status_code == 200, joined.text
    room = joined.json()
    assert room["provider"] == "stub"
    assert room["recording_enabled"] is False
    assert room["room_url"].startswith("https://stub.daily.local/")
    assert room["token"].startswith("stub_token_")
    assert room["is_owner"] is False

    # The interviewer is the room owner and needs consent too.
    interviewer_no_consent = await client.post(
        f"/api/v1/interviews/{booking['id']}/join", headers=interviewer
    )
    assert interviewer_no_consent.status_code == 409
    interviewer_consent = await client.post(
        f"/api/v1/interviews/{booking['id']}/consent", json={}, headers=interviewer
    )
    assert interviewer_consent.status_code == 201
    interviewer_join = await client.post(
        f"/api/v1/interviews/{booking['id']}/join", headers=interviewer
    )
    assert interviewer_join.status_code == 200
    assert interviewer_join.json()["room_name"] == room["room_name"]
    assert interviewer_join.json()["is_owner"] is True

    overview = await client.get(f"/api/v1/interviews/{booking['id']}", headers=student)
    assert overview.status_code == 200
    overview_body = overview.json()
    assert overview_body["consent_accepted"] is True
    assert overview_body["room"]["recording_enabled"] is False
    assert "token" not in overview_body

    admin_overview = await client.get(
        f"/api/v1/interviews/{booking['id']}", headers=helpers.auth_header(helpers.ADMIN_ID)
    )
    assert admin_overview.status_code == 200
    denied_overview = await client.get(
        f"/api/v1/interviews/{booking['id']}",
        headers=helpers.auth_header(helpers.COLLEGE_USER_ID),
    )
    assert denied_overview.status_code == 403
    denied_join = await client.post(
        f"/api/v1/interviews/{booking['id']}/join",
        headers=helpers.auth_header(helpers.ADMIN_ID),
    )
    assert denied_join.status_code == 403


async def test_pending_payment_booking_cannot_join(client: AsyncClient) -> None:
    booking = await _confirmed_booking(client, funding="payment")
    assert booking["status"] == "pending_payment"
    response = await client.post(
        f"/api/v1/interviews/{booking['id']}/join",
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "booking_not_confirmed"


async def test_technical_events_context_and_admin_resolution(client: AsyncClient) -> None:
    booking = await _confirmed_booking(client)
    student = helpers.auth_header(helpers.STUDENT_ID)
    admin = helpers.auth_header(helpers.ADMIN_ID)

    event_response = await client.post(
        f"/api/v1/interviews/{booking['id']}/events",
        json={"type": "connection_lost", "metadata": {"network": "wifi"}},
        headers=student,
    )
    assert event_response.status_code == 201, event_response.text
    event = event_response.json()
    assert event["type"] == "connection_lost"
    assert event["resolution_status"] == "open"
    assert event["metadata"] == {"network": "wifi"}
    assert "cheating_score" not in event

    invalid = await client.post(
        f"/api/v1/interviews/{booking['id']}/events",
        json={"type": "gaze_away"},
        headers=student,
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "validation_error"

    wrong_user = await client.post(
        f"/api/v1/interviews/{booking['id']}/events",
        json={"type": "mic_muted"},
        headers=admin,
    )
    assert wrong_user.status_code == 403

    context = await client.post(
        f"/api/v1/interviews/{booking['id']}/context",
        json={"event_id": event["id"], "context_note": "Wi-Fi dropped at home."},
        headers=student,
    )
    assert context.status_code == 200, context.text
    assert context.json()["context_note"] == "Wi-Fi dropped at home."

    issues = await client.get("/api/v1/admin/issues?status=open", headers=admin)
    assert issues.status_code == 200
    matching = [item for item in issues.json()["items"] if item["id"] == event["id"]]
    assert len(matching) == 1
    assert matching[0]["student_id"] == str(helpers.STUDENT_ID)
    assert matching[0]["student_name"] == "Priya Sharma"
    assert matching[0]["context_note"] == "Wi-Fi dropped at home."

    student_blocked = await client.get("/api/v1/admin/issues", headers=student)
    assert student_blocked.status_code == 403

    resolved = await client.post(
        f"/api/v1/admin/issues/{event['id']}/resolve",
        json={"resolution_status": "restored"},
        headers=admin,
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["resolution_status"] == "restored"
    assert resolved.json()["resolved_by"] == str(helpers.ADMIN_ID)
    assert resolved.json()["resolved_at"] is not None

    audit_count = await _fetchval(
        "SELECT count(*) FROM audit_log WHERE action = 'issue_resolved' AND entity_id = $1",
        uuid.UUID(event["id"]),
    )
    assert audit_count == 1


async def test_daily_webhook_attendance_and_replay_safety(
    client: AsyncClient, settings: Settings
) -> None:
    booking = await _confirmed_booking(client)
    student = helpers.auth_header(helpers.STUDENT_ID)
    await client.post(f"/api/v1/interviews/{booking['id']}/consent", json={}, headers=student)
    joined = await client.post(f"/api/v1/interviews/{booking['id']}/join", headers=student)
    assert joined.status_code == 200
    room_name = joined.json()["room_name"]

    no_secret = await client.post("/api/v1/interviews/webhooks/daily", json={})
    assert no_secret.status_code == 503

    settings.daily_webhook_secret = "daily_test_secret"
    payload = {
        "id": "evt_daily_1",
        "event": "participant.left",
        "payload": {"room_name": room_name},
    }
    bad_auth = await client.post(
        "/api/v1/interviews/webhooks/daily",
        json=payload,
        headers={"Authorization": "Bearer wrong"},
    )
    assert bad_auth.status_code == 400
    assert bad_auth.json()["error"]["code"] == "webhook_invalid"

    headers = {"Authorization": "Bearer daily_test_secret"}
    processed = await client.post(
        "/api/v1/interviews/webhooks/daily", json=payload, headers=headers
    )
    assert processed.status_code == 200, processed.text
    assert processed.json()["status"] == "processed"
    assert processed.json()["booking_id"] == booking["id"]

    replay = await client.post("/api/v1/interviews/webhooks/daily", json=payload, headers=headers)
    assert replay.status_code == 200
    assert replay.json()["status"] == "duplicate"

    ended = await client.post(
        "/api/v1/interviews/webhooks/daily",
        json={"id": "evt_daily_2", "event": "meeting.ended", "payload": {"room_name": room_name}},
        headers=headers,
    )
    assert ended.status_code == 200
    assert ended.json()["booking_id"] == booking["id"]

    attendance_count = await _fetchval(
        "SELECT count(*) FROM attendance_events WHERE provider_event_id = ANY($1::text[])",
        ["evt_daily_1", "evt_daily_2"],
    )
    assert attendance_count == 2

    overview = await client.get(f"/api/v1/interviews/{booking['id']}", headers=student)
    assert overview.status_code == 200
    assert overview.json()["status"] == "completed"
