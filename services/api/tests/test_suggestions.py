"""End-to-end suggestion endpoints with a stubbed Gemini provider.

No network access: `GeminiClient.suggest` is monkeypatched, so the tests exercise
our grounding, fallback, persistence and feedback logic against realistic model
payloads — including deliberately malicious ones.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator

import asyncpg
import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.schemas.suggestions import SuggestedChange
from app.services import gemini
from tests import helpers

JD_TEXT = (
    "Backend engineer. Must know Python, FastAPI and Kubernetes. "
    "Experience with Terraform is a plus."
)


@pytest.fixture(autouse=True)
async def clean_suggestions(database: str) -> AsyncIterator[None]:
    conn = await asyncpg.connect(helpers.raw_database_url())
    try:
        await conn.execute("DELETE FROM resume_versions WHERE student_id = $1", helpers.STUDENT_ID)
        await conn.execute(
            """
            INSERT INTO export_allowances (student_id, free_exports_remaining)
            VALUES ($1, 1)
            ON CONFLICT (student_id)
            DO UPDATE SET free_exports_remaining = 1, first_resume_id = NULL
            """,
            helpers.STUDENT_ID,
        )
        yield
        await conn.execute("DELETE FROM resume_versions WHERE student_id = $1", helpers.STUDENT_ID)
    finally:
        await conn.close()


def _headers() -> dict[str, str]:
    return helpers.auth_header(helpers.STUDENT_ID)


async def _scratch(client: AsyncClient, text: str = helpers.RESUME_TEXT) -> dict:
    response = await client.post(
        "/api/v1/resumes/scratch", json={"extracted_text": text}, headers=_headers()
    )
    assert response.status_code == 201, response.text
    return response.json()


async def _scan(client: AsyncClient, resume_id: str, jd_text: str = "") -> dict:
    response = await client.post(
        f"/api/v1/resumes/{resume_id}/scan", json={"jd_text": jd_text}, headers=_headers()
    )
    assert response.status_code == 200, response.text
    return response.json()


async def _app_with(settings: Settings, overrides: dict[str, object]) -> object:
    from app.factory import create_app

    return create_app(settings.model_copy(update=overrides))


@pytest.fixture
async def ai_client(client, settings: Settings) -> AsyncIterator[AsyncClient]:
    """App configured with a Gemini key; the outbound call is stubbed per test."""
    app = await _app_with(settings, {"gemini_api_key": "test-key"})
    async with app.router.lifespan_context(app):  # type: ignore[attr-defined]
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://testserver") as http:
            yield http


def _stub_provider(monkeypatch: pytest.MonkeyPatch, changes: list[dict] | Exception) -> None:
    async def fake_suggest(self, *, resume_text, scan=None, jd_text=""):  # type: ignore[no-untyped-def]
        if isinstance(changes, Exception):
            raise changes
        return [SuggestedChange.model_validate(item) for item in changes]

    monkeypatch.setattr(gemini.GeminiClient, "suggest", fake_suggest, raising=True)


def _payload(text: dict) -> dict:
    """Wrap suggestions the way Gemini's structured output returns them."""
    return {"suggestions": text}


# --- no key: deterministic fallback -----------------------------------------


async def test_suggestions_without_key_fall_back_to_rules(client) -> None:
    resume = await _scratch(client)
    response = await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "rules"
    assert body["fallback"] is True
    assert body["notice"], "the student must be told why this is not AI"
    assert body["suggestions"], "fallback must still return useful findings"
    assert body["engine_version"]


async def test_fallback_suggestions_are_grounded(client) -> None:
    resume = await _scratch(client)
    body = (
        await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    assert body["grounding_status"] in {"grounded", "partially_grounded"}
    for item in body["suggestions"]:
        assert item["status"] in {"grounded", "partially_grounded"}
        assert item["key"], "every suggestion needs a stable feedback key"


async def test_suggestions_use_the_latest_scan(client) -> None:
    resume = await _scratch(client)
    await _scan(client, resume["id"], JD_TEXT)

    body = (
        await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    assert body["scan_id"], "the suggestion batch should record which scan it came from"
    kinds = {item["kind"] for item in body["suggestions"]}
    assert "keyword_gap" in kinds, "a JD with missing keywords should produce a gap hint"


async def test_empty_resume_cannot_get_suggestions(client) -> None:
    resume = await _scratch(client, "   ")
    response = await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    assert response.status_code == 422


# --- AI path ----------------------------------------------------------------


async def test_grounded_ai_suggestions_are_returned(ai_client, monkeypatch) -> None:
    _stub_provider(
        monkeypatch,
        [
            {
                "kind": "strengthen_verb",
                "section": "experience",
                "original": "Built an async FastAPI service handling 50000 requests per day.",
                "proposed": "Engineered an async FastAPI service handling 50000 requests per day.",
                "rationale": "Stronger verb.",
                "evidence": ["Built an async FastAPI service handling 50000 requests per day."],
            }
        ],
    )
    resume = await _scratch(ai_client)
    body = (
        await ai_client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    assert body["source"] == "ai"
    assert body["fallback"] is False
    assert body["model"]
    assert body["prompt_version"] == gemini.PROMPT_VERSION
    assert body["grounding_status"] == "grounded"
    assert body["suggestions"][0]["status"] == "grounded"


async def test_invented_fact_never_reaches_the_response(ai_client, monkeypatch) -> None:
    """The red-team case: the model tries to add an employer."""
    _stub_provider(
        monkeypatch,
        [
            {
                "kind": "rewrite_bullet",
                "section": "experience",
                "original": "Reduced p95 latency by 40% through query optimization.",
                "proposed": "Reduced p95 latency by 40% at Stripe through query optimization.",
            }
        ],
    )
    resume = await _scratch(ai_client)
    body = (
        await ai_client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    # All AI output was rejected, so the deterministic engine took over.
    assert body["source"] == "rules"
    assert body["fallback"] is True
    assert "grounding" in (body["notice"] or "").lower() or "AI" in body["notice"]
    assert all("Stripe" not in item["proposed"] for item in body["suggestions"])


async def test_mixed_batch_keeps_only_grounded_suggestions(ai_client, monkeypatch) -> None:
    _stub_provider(
        monkeypatch,
        [
            {
                "kind": "strengthen_verb",
                "section": "experience",
                "original": "Led a team of 3 engineers to deliver an internal tool.",
                "proposed": "Owned delivery of an internal tool with 3 engineers.",
            },
            {
                "kind": "add_metric",
                "section": "experience",
                "original": "Reduced p95 latency by 40% through query optimization.",
                "proposed": "Reduced p95 latency by 95% through query optimization.",
            },
        ],
    )
    resume = await _scratch(ai_client)
    body = (
        await ai_client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    assert body["source"] == "ai"
    assert body["grounding_status"] == "partially_grounded"
    assert len(body["suggestions"]) == 1
    assert "95%" not in json.dumps(body["suggestions"])


async def test_provider_failure_degrades_to_rules(ai_client, monkeypatch) -> None:
    _stub_provider(monkeypatch, gemini.GeminiError("upstream exploded"))
    resume = await _scratch(ai_client)

    response = await ai_client.post(
        f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers()
    )

    assert response.status_code == 200, "an AI outage must not break the endpoint"
    body = response.json()
    assert body["source"] == "rules"
    assert body["fallback"] is True


async def test_open_circuit_breaker_skips_the_provider(ai_client, monkeypatch) -> None:
    _stub_provider(monkeypatch, gemini.CircuitOpenError("open"))
    resume = await _scratch(ai_client)

    body = (
        await ai_client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    assert body["source"] == "rules"
    assert body["fallback"] is True


async def test_empty_ai_batch_degrades_to_rules(ai_client, monkeypatch) -> None:
    _stub_provider(monkeypatch, [])
    resume = await _scratch(ai_client)

    body = (
        await ai_client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    assert body["source"] == "rules"
    assert body["fallback"] is True
    assert body["suggestions"]


# --- read + feedback --------------------------------------------------------


async def test_latest_suggestions_returns_the_last_batch(client) -> None:
    resume = await _scratch(client)
    created = (
        await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    fetched = await client.get(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())

    assert fetched.status_code == 200, fetched.text
    assert fetched.json()["id"] == created["id"]


async def test_latest_suggestions_404_before_any_run(client) -> None:
    resume = await _scratch(client)
    response = await client.get(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    assert response.status_code == 404


async def test_feedback_is_recorded_and_not_double_counted(client) -> None:
    resume = await _scratch(client)
    body = (
        await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()
    key = body["suggestions"][0]["key"]

    url = f"/api/v1/resumes/{resume['id']}/suggestions/{body['id']}/feedback"
    first = await client.post(
        url, json={"suggestion_key": key, "status": "applied"}, headers=_headers()
    )
    assert first.status_code == 200, first.text
    assert first.json()["accepted_so_far"] == 1

    # Toggling to dismissed updates the row rather than appending a second one.
    second = await client.post(
        url, json={"suggestion_key": key, "status": "dismissed"}, headers=_headers()
    )
    assert second.status_code == 200, second.text
    assert second.json()["accepted_so_far"] == 0
    assert second.json()["dismissed_so_far"] == 1


async def test_feedback_rejects_unknown_key(client) -> None:
    resume = await _scratch(client)
    body = (
        await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()

    response = await client.post(
        f"/api/v1/resumes/{resume['id']}/suggestions/{body['id']}/feedback",
        json={"suggestion_key": "deadbeefdeadbeef", "status": "applied"},
        headers=_headers(),
    )
    assert response.status_code == 404


async def test_suggestions_are_scoped_to_the_owner(client) -> None:
    resume = await _scratch(client)
    response = await client.post(
        f"/api/v1/resumes/{resume['id']}/suggestions",
        headers=helpers.auth_header(helpers.INTERVIEWER_ID),
    )
    assert response.status_code == 403


async def test_admin_can_read_acceptance_metrics(client) -> None:
    resume = await _scratch(client)
    body = (
        await client.post(f"/api/v1/resumes/{resume['id']}/suggestions", headers=_headers())
    ).json()
    await client.post(
        f"/api/v1/resumes/{resume['id']}/suggestions/{body['id']}/feedback",
        json={"suggestion_key": body["suggestions"][0]["key"], "status": "applied"},
        headers=_headers(),
    )

    response = await client.get(
        "/api/v1/admin/metrics/suggestions", headers=helpers.auth_header(helpers.ADMIN_ID)
    )
    assert response.status_code == 200, response.text
    metrics = response.json()
    assert metrics["batches"] >= 1
    assert metrics["applied"] >= 1
    assert metrics["acceptance_rate"] is not None


async def test_metrics_are_admin_only(client) -> None:
    response = await client.get("/api/v1/admin/metrics/suggestions", headers=_headers())
    assert response.status_code == 403
