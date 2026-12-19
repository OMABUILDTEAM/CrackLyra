"""Grounded résumé suggestions from Gemini, with timeouts and a circuit breaker.

The model is asked for structured JSON, not prose, so the response is a list of
proposed edits that the grounding validator can inspect one by one. Nothing here
mutates the résumé: this module only proposes.

Reliability is deliberately boring. A résumé scan is the product's first
"working" moment, so a slow or broken AI provider must degrade to the
deterministic engine instead of turning the endpoint into a 500.
"""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any

import httpx

from app.core.config import Settings
from app.core.logging import get_logger
from app.schemas.suggestions import SuggestedChange

logger = get_logger(__name__)

PROMPT_VERSION = "suggestions-v1"

MAX_SUGGESTIONS = 12
MAX_RESUME_CHARS = 12_000
MAX_JD_CHARS = 4_000

SYSTEM_INSTRUCTION = """You are an ATS résumé editor for early-career engineering students in India.

Absolute rules:
1. Never invent any fact. Do not add employers, job titles, degrees, universities,
   certifications, technologies, team sizes, percentages, durations, or numbers
   that are not already present in the résumé text.
2. Every rewrite must keep the original claims intact. You may change wording,
   voice, and ordering; you may not add substance.
3. `original` must be copied verbatim from the résumé, character for character.
4. `evidence` must contain verbatim spans copied from the résumé that justify the
   suggestion. Leave it empty when the suggestion needs no evidence.
5. If the résumé genuinely has nothing to improve for a category, return fewer
   suggestions rather than filling a quota.
6. Never produce a suggestion that implies experience the student does not have,
   even if the job description asks for it. For missing keywords, phrase the
   suggestion as something the student should add only if it is true.

Return only JSON that matches the provided schema."""

# Gemini structured-output schema (an OpenAPI subset).
RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "suggestions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "kind": {
                        "type": "STRING",
                        "enum": [
                            "rewrite_bullet",
                            "add_metric",
                            "strengthen_verb",
                            "add_section",
                            "keyword_gap",
                            "tighten_wording",
                        ],
                    },
                    "section": {"type": "STRING"},
                    "original": {"type": "STRING"},
                    "proposed": {"type": "STRING"},
                    "rationale": {"type": "STRING"},
                    "evidence": {"type": "ARRAY", "items": {"type": "STRING"}},
                },
                "required": ["kind", "section", "proposed"],
            },
        }
    },
    "required": ["suggestions"],
}


class GeminiError(RuntimeError):
    """A provider call failed for a reason the caller may want to log."""


class CircuitOpenError(GeminiError):
    """Too many consecutive failures; skip the provider until it cools down."""


class CircuitBreaker:
    """Consecutive-failure breaker.

    Small on purpose: the API is a single asyncio event loop, so a plain
    counter plus a monotonic deadline is enough and needs no lock.
    """

    def __init__(self, failure_threshold: int, reset_seconds: int) -> None:
        self._threshold = max(1, failure_threshold)
        self._reset_seconds = max(1, reset_seconds)
        self._failures = 0
        self._opened_at: float | None = None

    @property
    def is_open(self) -> bool:
        if self._opened_at is None:
            return False
        if time.monotonic() - self._opened_at >= self._reset_seconds:
            # Half-open: allow one probe call through.
            self._opened_at = None
            self._failures = self._threshold - 1
            return False
        return True

    def record_success(self) -> None:
        self._failures = 0
        self._opened_at = None

    def record_failure(self) -> None:
        self._failures += 1
        if self._failures >= self._threshold:
            self._opened_at = time.monotonic()
            logger.warning(
                "gemini_circuit_open",
                failures=self._failures,
                reset_seconds=self._reset_seconds,
            )

    def snapshot(self) -> dict[str, int | bool]:
        return {
            "open": self.is_open,
            "consecutive_failures": self._failures,
            "threshold": self._threshold,
        }


def _scan_digest(scan: dict[str, Any] | None) -> str:
    """Compact the deterministic scan into hints, so the model aims at real gaps."""
    if not scan:
        return "No deterministic scan is available for this résumé."
    readability = scan.get("readability") or {}
    sections = scan.get("sections") or {}
    jd_match = scan.get("jd_match") or {}

    lines = [
        f"- Estimated ATS score: {scan.get('estimated_score', 'unknown')}/100",
        f"- Word count: {readability.get('word_count', 'unknown')}",
        f"- Bullet points: {readability.get('bullet_count', 'unknown')}",
        f"- Measurable metrics found: {readability.get('metric_count', 'unknown')}",
        f"- Missing sections: {', '.join(sections.get('missing') or []) or 'none'}",
    ]
    weak = readability.get("weak_phrases") or []
    if weak:
        lines.append(f"- Weak phrases present: {', '.join(weak)}")
    missing_keywords = jd_match.get("missing") or []
    if missing_keywords:
        lines.append(
            "- Job-description keywords absent from the résumé "
            "(suggest only if the student truly has them): " + ", ".join(missing_keywords[:20])
        )
    return "\n".join(lines)


def build_prompt(resume_text: str, scan: dict[str, Any] | None, jd_text: str) -> str:
    """Assemble the user turn. Kept pure so tests can assert on it."""
    resume = resume_text[:MAX_RESUME_CHARS]
    parts = [
        "## Deterministic scan findings",
        _scan_digest(scan),
        "",
        "## Résumé text",
        "```",
        resume,
        "```",
    ]
    if jd_text.strip():
        parts += [
            "",
            "## Target job description",
            "```",
            jd_text[:MAX_JD_CHARS],
            "```",
        ]
    parts += [
        "",
        f"Propose at most {MAX_SUGGESTIONS} suggestions, highest impact first.",
    ]
    return "\n".join(parts)


class GeminiClient:
    def __init__(self, settings: Settings) -> None:
        self._model = settings.gemini_model
        self._base_url = settings.gemini_base_url.rstrip("/")
        self._api_key = settings.gemini_api_key
        self._timeout = settings.gemini_timeout_seconds
        self._max_retries = max(0, settings.gemini_max_retries)
        self._backoff = settings.gemini_retry_backoff_seconds
        self.breaker = CircuitBreaker(
            settings.gemini_breaker_failures, settings.gemini_breaker_reset_seconds
        )

    @property
    def model(self) -> str:
        return self._model

    async def suggest(
        self,
        *,
        resume_text: str,
        scan: dict[str, Any] | None,
        jd_text: str = "",
    ) -> list[SuggestedChange]:
        """Return validated suggestions, or raise if the provider is unusable."""
        if not self._api_key:
            raise GeminiError("Gemini API key is not configured")
        if self.breaker.is_open:
            raise CircuitOpenError("Gemini circuit breaker is open")

        payload = {
            "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
            "contents": [
                {"role": "user", "parts": [{"text": build_prompt(resume_text, scan, jd_text)}]}
            ],
            "generationConfig": {
                "temperature": 0.2,
                "topP": 0.9,
                "maxOutputTokens": 4096,
                "responseMimeType": "application/json",
                "responseSchema": RESPONSE_SCHEMA,
            },
        }

        last_error: Exception | None = None
        for attempt in range(self._max_retries + 1):
            try:
                body = await self._post(payload)
                changes = _parse_suggestions(body)
            except CircuitOpenError:
                raise
            except GeminiError as exc:
                last_error = exc
                self.breaker.record_failure()
                if not _retryable(exc) or attempt == self._max_retries:
                    break
                delay = self._backoff * (2**attempt)
                logger.info("gemini_retry", attempt=attempt + 1, delay_seconds=delay)
                await asyncio.sleep(delay)
                continue
            else:
                self.breaker.record_success()
                return changes

        raise GeminiError(str(last_error) if last_error else "Gemini call failed")

    async def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{self._base_url}/models/{self._model}:generateContent"
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.post(
                    url, json=payload, headers={"x-goog-api-key": self._api_key}
                )
        except httpx.TimeoutException as exc:
            raise _TimeoutError("Gemini request timed out") from exc
        except httpx.HTTPError as exc:
            raise _TransportError(f"Gemini transport error: {type(exc).__name__}") from exc

        if response.status_code >= 400:
            detail = _error_detail(response)
            logger.warning("gemini_http_error", status=response.status_code, detail=detail)
            if response.status_code in {408, 429} or response.status_code >= 500:
                raise _RetryableError(f"Gemini HTTP {response.status_code}: {detail}")
            raise GeminiError(f"Gemini HTTP {response.status_code}: {detail}")

        try:
            return response.json()
        except ValueError as exc:
            raise _RetryableError("Gemini returned a non-JSON envelope") from exc


class _RetryableError(GeminiError):
    pass


class _TimeoutError(_RetryableError):
    pass


class _TransportError(_RetryableError):
    pass


def _retryable(exc: GeminiError) -> bool:
    return isinstance(exc, _RetryableError)


def _error_detail(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return response.text[:200]
    if isinstance(body, dict):
        error = body.get("error")
        if isinstance(error, dict) and isinstance(error.get("message"), str):
            return error["message"][:200]
    return str(body)[:200]


def _extract_text(body: dict[str, Any]) -> str:
    candidates = body.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        feedback = body.get("promptFeedback") or {}
        blocked = feedback.get("blockReason") if isinstance(feedback, dict) else None
        raise GeminiError(f"Gemini returned no candidates (blockReason={blocked})")

    content = candidates[0].get("content") or {}
    parts = content.get("parts") or []
    chunks = [part.get("text", "") for part in parts if isinstance(part, dict)]
    text = "".join(chunks).strip()
    if not text:
        raise GeminiError("Gemini candidate contained no text part")
    return text


def _parse_suggestions(body: dict[str, Any]) -> list[SuggestedChange]:
    """Turn the model's JSON into validated objects, dropping malformed entries."""
    raw = _extract_text(body)
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise _RetryableError("Gemini returned malformed JSON") from exc

    if isinstance(parsed, dict):
        items = parsed.get("suggestions", [])
    elif isinstance(parsed, list):
        items = parsed
    else:
        items = []

    if not isinstance(items, list):
        raise GeminiError("Gemini suggestions payload was not a list")

    changes: list[SuggestedChange] = []
    for item in items[:MAX_SUGGESTIONS]:
        if not isinstance(item, dict):
            continue
        try:
            changes.append(SuggestedChange.model_validate(item))
        except Exception:  # noqa: BLE001 - one bad suggestion must not sink the batch
            logger.info("gemini_suggestion_discarded", reason="validation")
    return changes
