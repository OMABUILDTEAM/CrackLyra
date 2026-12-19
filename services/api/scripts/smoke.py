"""Smoke-test a running API instance end to end.

Usage:
    uv run python scripts/smoke.py --base-url http://127.0.0.1:8000

Exits non-zero on the first failed check so CI or a local script can gate on it.
"""

from __future__ import annotations

import argparse
import os
import random
import sys
import uuid
from datetime import UTC, datetime, timedelta
from uuid import UUID

import httpx
import jwt

DEFAULT_SECRET = "rolefizz-local-dev-secret-change-me"
STUDENT_ID = UUID("00000000-0000-0000-0000-000000000001")
INTERVIEWER_ID = UUID("00000000-0000-0000-0000-000000000002")
ADMIN_ID = UUID("00000000-0000-0000-0000-000000000003")

RESUME_TEXT = """Priya Sharma
priya@rolefizz.local | +91 90000 00000

SUMMARY
Backend engineer building Python services.

EXPERIENCE
- Built an async FastAPI service handling 50000 requests per day.
- Reduced p95 latency by 40% through query optimization.
- Led a team of 3 engineers to ship an internal tool.

EDUCATION
B.Tech in Computer Science, Demo University.

SKILLS
Python, FastAPI, PostgreSQL, Redis
"""


def _pdf(text: str) -> bytes:
    """Minimal text-based PDF built with reportlab (already a dependency)."""
    import io

    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    buffer = io.BytesIO()
    page = canvas.Canvas(buffer, pagesize=A4)
    y = 800
    for line in text.split("\n"):
        page.drawString(40, y, line)
        y -= 14
    page.save()
    return buffer.getvalue()


def _token(user_id: UUID, secret: str) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": str(user_id),
            "aud": "authenticated",
            "role": "authenticated",
            "iat": now,
            "exp": now + timedelta(minutes=10),
            "email": f"{user_id}@rolefizz.local",
        },
        secret,
        algorithm="HS256",
    )


def _check(name: str, response: httpx.Response, expected: int) -> None:
    if response.status_code != expected:
        print(f"FAIL {name}: expected {expected}, got {response.status_code}")
        print(response.text)
        raise SystemExit(1)
    print(f"PASS {name} ({response.status_code})")


def main() -> None:
    parser = argparse.ArgumentParser(description="RoleFizz API smoke test")
    parser.add_argument(
        "--base-url",
        default=os.getenv("API_BASE_URL", "http://127.0.0.1:8000"),
    )
    args = parser.parse_args()
    secret = os.getenv("SUPABASE_JWT_SECRET", DEFAULT_SECRET)

    with httpx.Client(base_url=args.base_url, timeout=10) as client:
        health = client.get("/healthz")
        _check("healthz", health, 200)
        if health.json().get("status") != "ok":
            raise SystemExit(f"FAIL healthz payload: {health.text}")

        ready = client.get("/readyz")
        _check("readyz", ready, 200)
        if ready.json().get("checks", {}).get("database") != "up":
            raise SystemExit(f"FAIL readyz payload: {ready.text}")

        _check("me without token", client.get("/api/v1/me"), 401)

        student = {"Authorization": f"Bearer {_token(STUDENT_ID, secret)}"}
        me = client.get("/api/v1/me", headers=student)
        _check("me as student", me, 200)
        if me.json().get("role") != "student":
            raise SystemExit(f"FAIL student role: {me.text}")

        _check(
            "student blocked from admin",
            client.get("/api/v1/admin/whoami", headers=student),
            403,
        )

        admin = {"Authorization": f"Bearer {_token(ADMIN_ID, secret)}"}
        _check("admin allowed", client.get("/api/v1/admin/whoami", headers=admin), 200)

        # --- Phase 1: résumé spine -------------------------------------------
        upload = client.post(
            "/api/v1/resumes",
            files={"file": ("resume.pdf", _pdf(RESUME_TEXT), "application/pdf")},
            headers=student,
        )
        _check("resume upload", upload, 201)
        resume = upload.json()
        if resume.get("word_count", 0) < 20:
            raise SystemExit(f"FAIL extraction produced too little text: {upload.text}")

        bad_upload = client.post(
            "/api/v1/resumes",
            files={"file": ("notes.txt", b"not a pdf", "text/plain")},
            headers=student,
        )
        _check("non-pdf rejected", bad_upload, 422)

        scan = client.post(
            f"/api/v1/resumes/{resume['id']}/scan",
            json={"jd_text": "Python engineer with FastAPI and PostgreSQL experience"},
            headers=student,
        )
        _check("resume scan", scan, 200)
        if scan.json().get("score_label") != "estimate":
            raise SystemExit(f"FAIL scan score label: {scan.text}")

        export = client.post(f"/api/v1/resumes/{resume['id']}/export", headers=student)
        _check("resume export", export, 200)
        exported = export.json()

        download = client.get(
            f"/api/v1/resumes/{resume['id']}/exports/{exported['export_id']}/download",
            headers=student,
        )
        _check("export download", download, 200)
        if not download.content.startswith(b"%PDF-"):
            raise SystemExit("FAIL export did not return a PDF")

        # Re-exporting the same résumé must not spend another credit.
        reexport = client.post(f"/api/v1/resumes/{resume['id']}/export", headers=student)
        _check("re-export allowed", reexport, 200)
        if reexport.json().get("charged") is not False:
            raise SystemExit(f"FAIL re-export charged a credit: {reexport.text}")

        scratch = client.post(
            "/api/v1/resumes/scratch",
            json={"extracted_text": RESUME_TEXT},
            headers=student,
        )
        _check("scratch resume", scratch, 201)
        blocked = client.post(f"/api/v1/resumes/{scratch.json()['id']}/export", headers=student)
        _check("allowance exhausted", blocked, 409)

        # --- Phase 1: payments ----------------------------------------------
        order = client.post("/api/v1/payments/orders", headers=student)
        _check("create order", order, 201)
        order_body = order.json()
        if order_body.get("currency") != "INR":
            raise SystemExit(f"FAIL order currency: {order.text}")
        _check(
            "read order",
            client.get(f"/api/v1/payments/orders/{order_body['order_id']}", headers=student),
            200,
        )
        _check(
            "order hidden from others",
            client.post(
                "/api/v1/payments/orders",
                headers={"Authorization": f"Bearer {_token(ADMIN_ID, secret)}"},
            ),
            403,
        )
        _check(
            "webhook rejects unsigned",
            client.post("/api/v1/payments/webhook", content=b"{}"),
            400 if os.getenv("RAZORPAY_WEBHOOK_SECRET") else 503,
        )

        # --- Phase 2: grounded suggestions ----------------------------------
        suggestions = client.post(
            f"/api/v1/resumes/{scratch.json()['id']}/suggestions", headers=student
        )
        _check("generate suggestions", suggestions, 200)
        batch = suggestions.json()
        if not batch.get("suggestions"):
            raise SystemExit(f"FAIL suggestions were empty: {suggestions.text}")
        if batch.get("grounding_status") not in {"grounded", "partially_grounded"}:
            raise SystemExit(f"FAIL grounding status: {suggestions.text}")
        if os.getenv("GEMINI_API_KEY"):
            if batch.get("source") != "ai":
                raise SystemExit(
                    f"FAIL expected the AI path with a key present: {suggestions.text}"
                )
        else:
            if batch.get("source") != "rules" or batch.get("fallback") is not True:
                raise SystemExit(
                    f"FAIL expected the rules fallback without a key: {suggestions.text}"
                )
            if not batch.get("notice"):
                raise SystemExit("FAIL the fallback must carry a notice")
        first_key = batch["suggestions"][0]["key"]
        if not first_key:
            raise SystemExit("FAIL every suggestion needs a feedback key")

        latest = client.get(f"/api/v1/resumes/{scratch.json()['id']}/suggestions", headers=student)
        _check("latest suggestions", latest, 200)
        if latest.json().get("id") != batch.get("id"):
            raise SystemExit(f"FAIL latest suggestions returned another batch: {latest.text}")

        feedback = client.post(
            f"/api/v1/resumes/{scratch.json()['id']}/suggestions/{batch['id']}/feedback",
            json={"suggestion_key": first_key, "status": "applied"},
            headers=student,
        )
        _check("suggestion feedback", feedback, 200)
        if feedback.json().get("accepted_so_far", 0) < 1:
            raise SystemExit(f"FAIL feedback was not counted: {feedback.text}")

        metrics = client.get("/api/v1/admin/metrics/suggestions", headers=admin)
        _check("suggestion metrics", metrics, 200)
        if metrics.json().get("batches", 0) < 1:
            raise SystemExit(f"FAIL metrics counted no batches: {metrics.text}")

        _check(
            "student blocked from suggestion metrics",
            client.get("/api/v1/admin/metrics/suggestions", headers=student),
            403,
        )

        # --- Phase 3: availability, booking, payments -----------------------
        interviewer = {"Authorization": f"Bearer {_token(INTERVIEWER_ID, secret)}"}
        start = (
            datetime.now(UTC) + timedelta(days=30, minutes=random.randint(0, 500_000))
        ).replace(microsecond=0)
        window = {
            "start_at": start.isoformat(),
            "end_at": (start + timedelta(hours=1)).isoformat(),
        }
        slot_response = client.post("/api/v1/slots", json=window, headers=interviewer)
        _check("create slot", slot_response, 201)
        slot = slot_response.json()
        if not slot.get("start_at_ist", "").endswith("+05:30"):
            raise SystemExit(f"FAIL slot was not serialized in IST: {slot_response.text}")

        _check(
            "student blocked from creating a slot",
            client.post("/api/v1/slots", json=window, headers=student),
            403,
        )

        book_headers = {**student, "Idempotency-Key": f"smoke-{uuid.uuid4().hex}"}
        booking_response = client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=book_headers,
        )
        _check("book slot", booking_response, 201)
        booking = booking_response.json()
        if booking.get("status") != "pending_payment":
            raise SystemExit(f"FAIL payment booking must hold first: {booking_response.text}")
        if not booking.get("payment", {}).get("stub"):
            raise SystemExit(f"FAIL booking checkout was not a stub: {booking_response.text}")

        replay = client.post(
            "/api/v1/bookings",
            json={"slot_id": slot["id"], "funding": "payment"},
            headers=book_headers,
        )
        _check("booking idempotent replay", replay, 201)
        if replay.json().get("id") != booking.get("id"):
            raise SystemExit(f"FAIL idempotent replay created a second booking: {replay.text}")

        capture = client.post(
            f"/api/v1/payments/orders/{booking['payment']['order_id']}/simulate-capture",
            headers=student,
        )
        _check("simulate payment capture", capture, 200)
        if capture.json().get("booking_status") != "confirmed":
            raise SystemExit(f"FAIL capture did not confirm the booking: {capture.text}")

        confirmed = client.get(f"/api/v1/bookings/{booking['id']}", headers=student)
        _check("read confirmed booking", confirmed, 200)
        if confirmed.json().get("status") != "confirmed":
            raise SystemExit(f"FAIL booking is not confirmed: {confirmed.text}")

        _check(
            "interviewer sees the booking",
            client.get("/api/v1/bookings/interviewer", headers=interviewer),
            200,
        )
        _check(
            "interviewer cannot book",
            client.post(
                "/api/v1/bookings",
                json={"slot_id": slot["id"], "funding": "payment"},
                headers=interviewer,
            ),
            403,
        )

        entitlements = client.get("/api/v1/entitlements", headers=student)
        _check("read entitlements", entitlements, 200)
        if entitlements.json().get("available") != 0:
            raise SystemExit(f"FAIL the paid credit was not consumed: {entitlements.text}")

        reconciliation = client.get("/api/v1/admin/reconciliation", headers=admin)
        _check("reconciliation", reconciliation, 200)
        if not reconciliation.json().get("ok"):
            raise SystemExit(f"FAIL reconciliation found orphans: {reconciliation.text}")
        _check(
            "student blocked from reconciliation",
            client.get("/api/v1/admin/reconciliation", headers=student),
            403,
        )

        missing = client.get("/api/v1/me", headers={"X-Request-ID": "req_smoke"})
        if missing.headers.get("X-Request-ID") != "req_smoke":
            raise SystemExit("FAIL request id header was not echoed")

    print("Smoke test passed.")


if __name__ == "__main__":
    try:
        main()
    except httpx.HTTPError as exc:
        print(f"FAIL transport error: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
