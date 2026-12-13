"""Gemini REST client: envelope parsing, retries, and the circuit breaker.

The network is never touched. `GeminiClient._post` is the single seam between
this code and the provider, so stubbing it exercises every branch that matters —
malformed envelopes, HTTP failures, partial payloads, and the retry policy that
keeps a slow provider from turning a scan into a 500.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

import pytest

from app.core.config import Settings
from app.services import gemini
from tests.helpers import RESUME_TEXT


def _settings(**overrides: Any) -> Settings:
    base: dict[str, Any] = {
        "app_env": "test",
        "database_url": "",
        "supabase_jwt_secret": "x" * 32,
        "gemini_api_key": "test-key",
        "gemini_model": "gemini-test",
        "gemini_max_retries": 2,
        "gemini_retry_backoff_seconds": 0.0,
        "gemini_breaker_failures": 2,
        "gemini_breaker_reset_seconds": 60,
    }
    base.update(overrides)
    return Settings(**base)


def _envelope(text: str) -> dict[str, Any]:
    return {"candidates": [{"content": {"parts": [{"text": text}]}}]}


def _suggestion_json(**overrides: Any) -> str:
    payload = {
        "kind": "strengthen_verb",
        "section": "experience",
        "original": "Built an async FastAPI service handling 50000 requests per day.",
        "proposed": "Engineered an async FastAPI service handling 50000 requests per day.",
        "rationale": "Stronger verb.",
        "evidence": ["Built an async FastAPI service handling 50000 requests per day."],
    }
    payload.update(overrides)
    return json.dumps({"suggestions": [payload]})


def _client(**overrides: Any) -> gemini.GeminiClient:
    return gemini.GeminiClient(_settings(**overrides))


# --- prompt construction ----------------------------------------------------


def test_prompt_includes_resume_scan_and_jd() -> None:
    scan = {
        "estimated_score": 62,
        "readability": {
            "word_count": 180,
            "bullet_count": 3,
            "metric_count": 2,
            "weak_phrases": ["responsible for"],
        },
        "sections": {"missing": ["projects"]},
        "jd_match": {"missing": ["Kubernetes"]},
    }
    prompt = gemini.build_prompt(RESUME_TEXT, scan, "We need Kubernetes.")

    assert "62/100" in prompt
    assert "responsible for" in prompt
    assert "projects" in prompt
    assert "Kubernetes" in prompt
    assert "Built an async FastAPI service" in prompt
    assert "Target job description" in prompt


def test_prompt_survives_a_missing_scan_and_jd() -> None:
    prompt = gemini.build_prompt(RESUME_TEXT, None, "")
    assert "No deterministic scan" in prompt
    assert "Target job description" not in prompt


def test_prompt_truncates_oversized_input() -> None:
    prompt = gemini.build_prompt("x" * 50_000, None, "y" * 10_000)
    assert len(prompt) < gemini.MAX_RESUME_CHARS + gemini.MAX_JD_CHARS + 600


# --- happy path -------------------------------------------------------------


async def test_successful_call_returns_changes(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        assert payload["generationConfig"]["responseMimeType"] == "application/json"
        assert payload["contents"][0]["role"] == "user"
        return _envelope(_suggestion_json())

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    client = _client()

    changes = await client.suggest(resume_text=RESUME_TEXT, scan=None)

    assert len(changes) == 1
    assert changes[0].kind == "strengthen_verb"
    assert client.breaker.snapshot()["consecutive_failures"] == 0


async def test_a_bare_list_payload_is_accepted(monkeypatch: pytest.MonkeyPatch) -> None:
    item = json.loads(_suggestion_json())["suggestions"][0]

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        return _envelope(json.dumps([item]))

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    assert len(await _client().suggest(resume_text=RESUME_TEXT, scan=None)) == 1


async def test_malformed_entries_are_dropped_not_fatal(monkeypatch: pytest.MonkeyPatch) -> None:
    good = json.loads(_suggestion_json())["suggestions"][0]

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        return _envelope(json.dumps({"suggestions": [good, {"kind": "not-a-kind"}, "junk"]}))

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    changes = await _client().suggest(resume_text=RESUME_TEXT, scan=None)
    assert [change.kind for change in changes] == ["strengthen_verb"]


async def test_response_is_capped(monkeypatch: pytest.MonkeyPatch) -> None:
    item = json.loads(_suggestion_json())["suggestions"][0]
    many = [dict(item, rationale=f"n={index}") for index in range(40)]

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        return _envelope(json.dumps({"suggestions": many}))

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    changes = await _client().suggest(resume_text=RESUME_TEXT, scan=None)
    assert len(changes) == gemini.MAX_SUGGESTIONS


# --- configuration ----------------------------------------------------------


async def test_missing_key_raises_without_calling_out(monkeypatch: pytest.MonkeyPatch) -> None:
    called = False

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        nonlocal called
        called = True
        return _envelope(_suggestion_json())

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    with pytest.raises(gemini.GeminiError):
        await _client(gemini_api_key="").suggest(resume_text=RESUME_TEXT, scan=None)
    assert not called, "an unconfigured client must not make a network call"


# --- provider failures ------------------------------------------------------


async def test_retryable_failure_is_retried_then_succeeds(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    attempts = 0

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise gemini._RetryableError("flaky")
        return _envelope(_suggestion_json())

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    changes = await _client().suggest(resume_text=RESUME_TEXT, scan=None)

    assert attempts == 2
    assert len(changes) == 1


async def test_permanent_error_is_not_retried(monkeypatch: pytest.MonkeyPatch) -> None:
    attempts = 0

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        nonlocal attempts
        attempts += 1
        raise gemini.GeminiError("bad request")

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    with pytest.raises(gemini.GeminiError):
        await _client().suggest(resume_text=RESUME_TEXT, scan=None)
    assert attempts == 1


async def test_retries_are_bounded(monkeypatch: pytest.MonkeyPatch) -> None:
    attempts = 0

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        nonlocal attempts
        attempts += 1
        raise gemini._TimeoutError("slow")

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    with pytest.raises(gemini.GeminiError):
        await _client(gemini_max_retries=2).suggest(resume_text=RESUME_TEXT, scan=None)
    assert attempts == 3


# --- response shapes --------------------------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"candidates": []},
        {"candidates": [{"content": {"parts": []}}]},
        {"promptFeedback": {"blockReason": "SAFETY"}},
    ],
)
async def test_unusable_envelopes_raise(monkeypatch: pytest.MonkeyPatch, body: dict) -> None:
    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        return body

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    with pytest.raises(gemini.GeminiError):
        await _client(gemini_max_retries=0).suggest(resume_text=RESUME_TEXT, scan=None)


async def test_non_json_text_is_retryable(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        return _envelope("here are some suggestions!")

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    with pytest.raises(gemini.GeminiError):
        await _client(gemini_max_retries=0).suggest(resume_text=RESUME_TEXT, scan=None)


# --- circuit breaker --------------------------------------------------------


def test_breaker_opens_after_threshold_and_half_opens_later(monkeypatch) -> None:
    now = {"t": 1000.0}
    monkeypatch.setattr(gemini.time, "monotonic", lambda: now["t"])
    breaker = gemini.CircuitBreaker(failure_threshold=2, reset_seconds=30)

    breaker.record_failure()
    assert not breaker.is_open
    breaker.record_failure()
    assert breaker.is_open

    # Before the reset window, calls are refused.
    now["t"] += 29
    assert breaker.is_open

    # After it, one probe is allowed through.
    now["t"] += 2
    assert not breaker.is_open

    breaker.record_success()
    assert breaker.snapshot()["consecutive_failures"] == 0


async def test_open_breaker_skips_the_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        raise gemini.GeminiError("down")

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    client = _client(gemini_max_retries=0, gemini_breaker_failures=1)

    with pytest.raises(gemini.GeminiError):
        await client.suggest(resume_text=RESUME_TEXT, scan=None)

    with pytest.raises(gemini.CircuitOpenError):
        await client.suggest(resume_text=RESUME_TEXT, scan=None)


async def test_success_resets_the_failure_streak(monkeypatch: pytest.MonkeyPatch) -> None:
    state = {"fail": True}

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        if state["fail"]:
            raise gemini.GeminiError("down")
        return _envelope(_suggestion_json())

    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)
    client = _client(gemini_max_retries=0, gemini_breaker_failures=2)

    with pytest.raises(gemini.GeminiError):
        await client.suggest(resume_text=RESUME_TEXT, scan=None)
    state["fail"] = False
    await client.suggest(resume_text=RESUME_TEXT, scan=None)

    assert client.breaker.snapshot()["consecutive_failures"] == 0
    assert not client.breaker.is_open


# --- HTTP layer -------------------------------------------------------------


async def test_http_5xx_is_retryable(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    class FakeClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc) -> None:
            return None

        async def post(self, url, json=None, headers=None):
            return httpx.Response(503, json={"error": {"message": "overloaded"}})

    monkeypatch.setattr(gemini.httpx, "AsyncClient", FakeClient)
    with pytest.raises(gemini._RetryableError):
        await _client()._post({})


async def test_http_4xx_is_permanent(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    class FakeClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc) -> None:
            return None

        async def post(self, url, json=None, headers=None):
            return httpx.Response(400, json={"error": {"message": "bad key"}})

    monkeypatch.setattr(gemini.httpx, "AsyncClient", FakeClient)
    with pytest.raises(gemini.GeminiError) as excinfo:
        await _client()._post({})
    assert not isinstance(excinfo.value, gemini._RetryableError)
    assert "bad key" in str(excinfo.value)


async def test_http_timeout_is_retryable(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    class FakeClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc) -> None:
            return None

        async def post(self, url, json=None, headers=None):
            raise httpx.ReadTimeout("slow")

    monkeypatch.setattr(gemini.httpx, "AsyncClient", FakeClient)
    with pytest.raises(gemini._TimeoutError):
        await _client()._post({})


async def test_backoff_does_not_block_the_event_loop(monkeypatch: pytest.MonkeyPatch) -> None:
    """The retry sleep must be awaited, not a blocking call."""
    delays: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        delays.append(seconds)

    async def fake_post(self, payload):  # type: ignore[no-untyped-def]
        raise gemini._RetryableError("flaky")

    monkeypatch.setattr(asyncio, "sleep", fake_sleep)
    monkeypatch.setattr(gemini.GeminiClient, "_post", fake_post)

    with pytest.raises(gemini.GeminiError):
        await _client(gemini_max_retries=2, gemini_retry_backoff_seconds=0.5).suggest(
            resume_text=RESUME_TEXT, scan=None
        )

    assert delays == [0.5, 1.0], "backoff should grow exponentially"
