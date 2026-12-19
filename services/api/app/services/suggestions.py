"""Suggestion orchestration: AI → grounding → deterministic fallback → persist.

The contract this module enforces is simple and absolute: **a suggestion that
reaches the database has either been validated against the résumé text, or was
produced by a rule that cannot introduce a claim.** There is no third path.

When AI is unavailable, misconfigured, slow, or returns nothing usable, the
student still gets suggestions and a `notice` explaining the downgrade
(REQ-10). The scan itself never depends on the AI provider.
"""

from __future__ import annotations

import hashlib
import uuid
from typing import Any

from app.core.config import Settings
from app.core.logging import get_logger
from app.db.models import AiSuggestion, ResumeScan, ResumeVersion
from app.schemas.suggestions import (
    GroundedSuggestion,
    GroundingStatus,
    SuggestedChange,
)
from app.services import grounding, rules
from app.services.gemini import PROMPT_VERSION, CircuitOpenError, GeminiClient, GeminiError

logger = get_logger(__name__)

MAX_PERSISTED = 12

AI_NOTICE = (
    "The AI editor is unavailable right now, so these are deterministic rule-based "
    "findings. They never add facts to your résumé, but they are less personalised."
)

REJECTED_NOTICE = (
    "The AI editor's suggestions did not pass factual grounding against your résumé, "
    "so they were replaced with rule-based findings. Nothing was added to your résumé."
)


def suggestion_key(kind: str, proposed: str) -> str:
    """Stable per-suggestion identifier for accept/reject feedback.

    Derived from content rather than list position, so two regenerations of the
    same advice still map to the same key.
    """
    digest = hashlib.sha256(f"{kind}|{proposed}".encode()).hexdigest()
    return digest[:16]


def _serialize(item: GroundedSuggestion) -> dict[str, Any]:
    return {**item.model_dump(), "key": suggestion_key(item.kind, item.proposed)}


def _rules_report(
    resume_text: str, scan: dict[str, Any] | None, jd_text: str = ""
) -> tuple[list[GroundedSuggestion], GroundingStatus]:
    """Rule-based suggestions, run through the same validator for consistency.

    Rules cannot invent facts, so this mostly confirms rather than repairs —
    but routing both paths through one validator means the stored
    `grounding_status` always means the same thing.
    """
    context = rules.RuleContext.from_scan(resume_text, scan)
    changes = rules.generate(context)
    if not changes:
        return [], "grounded"

    report = grounding.validate_suggestions(changes, resume_text, jd_text)
    usable = [item for item in report.suggestions if item.status != "rejected"]
    if not usable:
        # A rule whose wording trips the validator is a bug in the rule, not a
        # reason to show the student nothing. Keep the report status honest.
        return report.suggestions, "rejected"
    return usable, report.status


async def build_suggestions(
    *,
    settings: Settings,
    client: GeminiClient | None,
    resume: ResumeVersion,
    scan_row: ResumeScan | None,
    jd_text: str = "",
) -> AiSuggestion:
    """Produce and persist one batch of suggestions for a résumé."""
    resume_text = resume.extracted_text
    scan_payload: dict[str, Any] | None = None
    if scan_row is not None:
        scan_payload = {
            "readability": scan_row.readability_json,
            "sections": scan_row.sections_json,
            "jd_match": scan_row.jd_match_json,
            "estimated_score": scan_row.estimated_score,
        }

    source: str = "rules"
    model = ""
    prompt_version = ""
    engine_version = rules.ENGINE_VERSION
    fallback = False
    notice: str | None = None
    grounding_status: GroundingStatus = "grounded"
    summary: dict[str, Any] = {}
    persisted: list[GroundedSuggestion] = []

    ai_changes: list[SuggestedChange] | None = None
    if client is not None and settings.ai_enabled:
        try:
            ai_changes = await client.suggest(
                resume_text=resume_text, scan=scan_payload, jd_text=jd_text
            )
        except CircuitOpenError as exc:
            notice = AI_NOTICE
            logger.info("suggestions_ai_skipped", reason="circuit_open", detail=str(exc))
        except GeminiError as exc:
            notice = AI_NOTICE
            logger.warning("suggestions_ai_failed", error=str(exc))
    elif not settings.ai_enabled:
        notice = AI_NOTICE

    if ai_changes:
        report = grounding.validate_suggestions(ai_changes, resume_text, jd_text)
        usable = [item for item in report.suggestions if item.status != "rejected"]
        summary = dict(report.summary)
        if usable:
            persisted = usable[:MAX_PERSISTED]
            source = "ai"
            model = client.model if client else ""
            prompt_version = PROMPT_VERSION
            engine_version = grounding.ENGINE_VERSION
            grounding_status = report.status
        else:
            fallback = True
            notice = REJECTED_NOTICE
            logger.warning(
                "suggestions_all_rejected",
                total=summary.get("total", 0),
                resume_id=str(resume.id),
            )
    elif ai_changes is not None:
        # The provider answered, but with nothing actionable.
        fallback = True
        notice = notice or AI_NOTICE

    if not persisted:
        persisted, grounding_status = _rules_report(resume_text, scan_payload, jd_text)
        source = "rules"
        engine_version = rules.ENGINE_VERSION
        model = ""
        prompt_version = ""
        if not fallback:
            fallback = True
        summary = {
            "total": len(persisted),
            "grounded": sum(1 for item in persisted if item.status == "grounded"),
            "partially_grounded": sum(
                1 for item in persisted if item.status == "partially_grounded"
            ),
            "rejected": sum(1 for item in persisted if item.status == "rejected"),
            "engine_version": rules.ENGINE_VERSION,
        }

    row = AiSuggestion(
        id=uuid.uuid4(),
        resume_id=resume.id,
        scan_id=scan_row.id if scan_row is not None else None,
        model=model,
        prompt_version=prompt_version,
        engine_version=engine_version,
        source=source,
        fallback=fallback,
        notice=notice,
        suggestions_json=[_serialize(item) for item in persisted],
        grounding_status=grounding_status,
        grounding_summary=summary,
    )
    return row
