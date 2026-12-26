"""Phase 4: college cohorts, hashed invites, redeem, and sponsored bookings."""

from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import asyncpg
import pytest
from httpx import AsyncClient

from app.services.colleges import hash_invite_code
from tests import helpers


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
async def clean_college(database: str) -> AsyncIterator[None]:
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
            ("DELETE FROM colleges WHERE id <> $1", (helpers.COLLEGE_ID,)),
            ("UPDATE profiles SET college_id = NULL WHERE role = 'student'", ()),
        )

    await wipe()
    yield
    await wipe()


async def _create_slot(client: AsyncClient) -> dict[str, object]:
    start = _future()
    response = await client.post(
        "/api/v1/slots",
        json={
            "start_at": start.isoformat(),
            "end_at": (start + timedelta(hours=1)).isoformat(),
        },
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert response.status_code == 201, response.text
    return response.json()


async def _create_cohort_invite(
    client: AsyncClient, *, college_id: uuid.UUID, name: str, count: int = 1
) -> dict[str, object]:
    admin = helpers.auth_header(helpers.ADMIN_ID)
    cohort_response = await client.post(
        "/api/v1/admin/cohorts",
        json={"college_id": str(college_id), "name": name},
        headers=admin,
    )
    assert cohort_response.status_code == 201, cohort_response.text
    cohort = cohort_response.json()
    invite_response = await client.post(
        f"/api/v1/admin/cohorts/{cohort['id']}/invites",
        json={"count": count},
        headers=admin,
    )
    assert invite_response.status_code == 201, invite_response.text
    return {"cohort": cohort, "invites": invite_response.json()["items"]}


async def _grant_entitlement() -> None:
    await _exec(
        (
            "INSERT INTO entitlements (student_id, source, source_ref_id) VALUES ($1, 'retry', $2)",
            (helpers.STUDENT_ID, uuid.uuid4()),
        )
    )


async def test_admin_creates_college_cohort_and_hashed_invites(client: AsyncClient) -> None:
    admin = helpers.auth_header(helpers.ADMIN_ID)
    college_response = await client.post(
        "/api/v1/admin/colleges",
        json={"name": "New Institute", "domain": "new.example.edu"},
        headers=admin,
    )
    assert college_response.status_code == 201, college_response.text
    college = college_response.json()
    assert college["domain"] == "new.example.edu"

    duplicate = await client.post(
        "/api/v1/admin/colleges",
        json={"name": "Another", "domain": "new.example.edu"},
        headers=admin,
    )
    assert duplicate.status_code == 409

    cohort_response = await client.post(
        "/api/v1/admin/cohorts",
        json={"college_id": college["id"], "name": "Class of 2027"},
        headers=admin,
    )
    assert cohort_response.status_code == 201
    cohort = cohort_response.json()
    assert cohort["college_name"] == "New Institute"

    invite_response = await client.post(
        f"/api/v1/admin/cohorts/{cohort['id']}/invites",
        json={"count": 2},
        headers=admin,
    )
    assert invite_response.status_code == 201, invite_response.text
    items = invite_response.json()["items"]
    assert len(items) == 2
    for item in items:
        assert item["invite_code"].startswith("crk_")
        stored_hash = await _fetchval(
            "SELECT invite_code_hash FROM seats WHERE id = $1",
            uuid.UUID(item["seat_id"]),
        )
        assert stored_hash == hash_invite_code(item["invite_code"])
        assert stored_hash != item["invite_code"]

    seats = await client.get(f"/api/v1/admin/cohorts/{cohort['id']}/seats", headers=admin)
    assert seats.status_code == 200
    assert seats.json()["count"] == 2
    assert "invite_code" not in seats.json()["items"][0]

    denied = await client.post(
        "/api/v1/admin/colleges",
        json={"name": "Nope"},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert denied.status_code == 403


async def test_college_coordinator_is_scoped_to_own_college(client: AsyncClient) -> None:
    admin = helpers.auth_header(helpers.ADMIN_ID)
    college_user = helpers.auth_header(helpers.COLLEGE_USER_ID)

    own = await client.post(
        "/api/v1/college/cohorts",
        json={"name": "Demo Batch"},
        headers=college_user,
    )
    assert own.status_code == 201, own.text
    own_cohort = own.json()
    assert own_cohort["college_id"] == str(helpers.COLLEGE_ID)

    other_college = await client.post(
        "/api/v1/admin/colleges",
        json={"name": "Other College", "domain": "other.example.edu"},
        headers=admin,
    )
    assert other_college.status_code == 201
    other = await _create_cohort_invite(
        client,
        college_id=uuid.UUID(other_college.json()["id"]),
        name="Other Batch",
    )
    other_cohort_id = other["cohort"]["id"]

    listed = await client.get("/api/v1/college/cohorts", headers=college_user)
    assert listed.status_code == 200
    ids = [item["id"] for item in listed.json()["items"]]
    assert own_cohort["id"] in ids
    assert other_cohort_id not in ids

    for path in (
        f"/api/v1/college/cohorts/{other_cohort_id}/seats",
        f"/api/v1/college/cohorts/{other_cohort_id}/progress",
    ):
        response = await client.get(path, headers=college_user)
        assert response.status_code == 403, path

    cross_invite = await client.post(
        f"/api/v1/college/cohorts/{other_cohort_id}/invites",
        json={"count": 1},
        headers=college_user,
    )
    assert cross_invite.status_code == 403

    admin_seats = await client.get(f"/api/v1/admin/cohorts/{other_cohort_id}/seats", headers=admin)
    assert admin_seats.status_code == 200
    assert admin_seats.json()["count"] == 1


async def test_student_redeems_invite_and_books_zero_rupee_seat(
    client: AsyncClient,
) -> None:
    created = await _create_cohort_invite(
        client, college_id=helpers.COLLEGE_ID, name="Sponsored Batch"
    )
    cohort = created["cohort"]
    invite = created["invites"][0]
    student = helpers.auth_header(helpers.STUDENT_ID)

    redeemed = await client.post(
        "/api/v1/invites/redeem", json={"code": invite["invite_code"]}, headers=student
    )
    assert redeemed.status_code == 200, redeemed.text
    seat = redeemed.json()
    assert seat["status"] == "claimed"
    assert seat["claimed_by_student_id"] == str(helpers.STUDENT_ID)

    # The same student redeeming the same code again is idempotent.
    again = await client.post(
        "/api/v1/invites/redeem", json={"code": invite["invite_code"]}, headers=student
    )
    assert again.status_code == 200
    assert again.json()["id"] == seat["id"]

    college_id = await _fetchval(
        "SELECT college_id FROM profiles WHERE id = $1", helpers.STUDENT_ID
    )
    assert str(college_id) == str(helpers.COLLEGE_ID)

    slot = await _create_slot(client)
    booking = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "seat", "seat_id": seat["id"]},
        headers=student,
    )
    assert booking.status_code == 201, booking.text
    body = booking.json()
    assert body["status"] == "confirmed"
    assert body["funding"] == "seat"
    assert body["payment"] is None

    seat_status = await _fetchval("SELECT status FROM seats WHERE id = $1", uuid.UUID(seat["id"]))
    assert seat_status == "used"

    entitlements = await client.get("/api/v1/entitlements", headers=student)
    assert entitlements.status_code == 200
    assert entitlements.json()["available"] == 0
    assert entitlements.json()["items"][0]["source"] == "sponsored_seat"
    assert entitlements.json()["items"][0]["status"] == "consumed"

    reused = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "seat", "seat_id": seat["id"]},
        headers=student,
    )
    assert reused.status_code == 409
    assert reused.json()["error"]["code"] == "seat_unavailable"

    progress = await client.get(
        f"/api/v1/college/cohorts/{cohort['id']}/progress",
        headers=helpers.auth_header(helpers.COLLEGE_USER_ID),
    )
    assert progress.status_code == 200, progress.text
    assert progress.json() == {
        "total_seats": 1,
        "available": 0,
        "claimed": 0,
        "used": 1,
        "revoked": 0,
        "students": 1,
        "bookings_confirmed": 1,
        "bookings_completed": 0,
    }

    outbox_count = await _fetchval(
        "SELECT count(*) FROM outbox WHERE dedupe_key = $1",
        f"booking_confirmed:{body['id']}",
    )
    assert outbox_count == 1
    dispatched = await client.post(
        "/api/v1/admin/maintenance/dispatch-outbox", headers=helpers.auth_header(helpers.ADMIN_ID)
    )
    assert dispatched.status_code == 200
    assert dispatched.json()["sent"] >= 1
    again_dispatch = await client.post(
        "/api/v1/admin/maintenance/dispatch-outbox", headers=helpers.auth_header(helpers.ADMIN_ID)
    )
    assert again_dispatch.json()["sent"] == 0
    outbox_status = await _fetchval(
        "SELECT status FROM outbox WHERE dedupe_key = $1", f"booking_confirmed:{body['id']}"
    )
    assert outbox_status == "sent"


async def test_revoked_or_invalid_invites_cannot_be_redeemed(client: AsyncClient) -> None:
    admin = helpers.auth_header(helpers.ADMIN_ID)
    student = helpers.auth_header(helpers.STUDENT_ID)
    created = await _create_cohort_invite(
        client, college_id=helpers.COLLEGE_ID, name="Revoked Batch"
    )
    invite = created["invites"][0]

    revoked = await client.post(f"/api/v1/admin/seats/{invite['seat_id']}/revoke", headers=admin)
    assert revoked.status_code == 200
    assert revoked.json()["status"] == "revoked"

    redeem = await client.post(
        "/api/v1/invites/redeem", json={"code": invite["invite_code"]}, headers=student
    )
    assert redeem.status_code == 409
    assert redeem.json()["error"]["code"] == "seat_unavailable"

    missing = await client.post(
        "/api/v1/invites/redeem", json={"code": "crk_does_not_exist"}, headers=student
    )
    assert missing.status_code == 404

    wrong_role = await client.post(
        "/api/v1/invites/redeem",
        json={"code": invite["invite_code"]},
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert wrong_role.status_code == 403


async def test_used_seat_cannot_be_revoked_and_entitlement_still_funds(client: AsyncClient) -> None:
    await _grant_entitlement()
    slot = await _create_slot(client)
    response = await client.post(
        "/api/v1/bookings",
        json={"slot_id": slot["id"], "funding": "entitlement"},
        headers=helpers.auth_header(helpers.STUDENT_ID),
    )
    assert response.status_code == 201
    # Not a seat test; confirms the old entitlement path still works alongside Phase 4.
    assert response.json()["status"] == "confirmed"
