"""Grounded résumé suggestions: generate, read, accept/reject, measure."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select

from app.api.deps import SessionDep, require_roles
from app.api.v1.routes.resumes import StudentUser, _get_owned_resume, _iso
from app.core.config import Settings
from app.core.errors import AppError, not_found
from app.core.logging import get_logger
from app.core.security import CurrentUser
from app.db.models import AiSuggestion, ResumeScan, SuggestionFeedback
from app.schemas.suggestions import (
    GroundedSuggestion,
    SuggestionFeedbackRequest,
    SuggestionFeedbackResponse,
    SuggestionMetrics,
    SuggestionsResponse,
)
from app.services import suggestions as suggestion_service
from app.services.gemini import GeminiClient

router = APIRouter(prefix="/resumes", tags=["suggestions"])
admin_router = APIRouter(prefix="/admin", tags=["suggestions"])
logger = get_logger(__name__)


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _gemini(request: Request) -> GeminiClient | None:
    client = getattr(request.app.state, "gemini", None)
    return client if isinstance(client, GeminiClient) else None


def _response(row: AiSuggestion, resume_id: uuid.UUID) -> SuggestionsResponse:
    return SuggestionsResponse(
        id=str(row.id),
        resume_id=str(resume_id),
        scan_id=str(row.scan_id) if row.scan_id else None,
        source=row.source,  # type: ignore[arg-type]
        model=row.model or None,
        prompt_version=row.prompt_version or None,
        engine_version=row.engine_version,
        grounding_status=row.grounding_status,  # type: ignore[arg-type]
        grounding_summary=row.grounding_summary or {},
        suggestions=[GroundedSuggestion.model_validate(item) for item in row.suggestions_json],
        fallback=row.fallback,
        notice=row.notice,
        created_at=_iso(row.created_at),
    )


@router.post("/{resume_id}/suggestions", response_model=SuggestionsResponse)
async def create_suggestions(
    request: Request,
    session: SessionDep,
    user: StudentUser,
    resume_id: uuid.UUID,
) -> SuggestionsResponse:
    """Generate grounded suggestions for a résumé.

    Uses the latest scan as context when one exists, along with that scan's
    ``jd_text`` for keyword-gap hints. This never fails because the AI provider
    is down: the deterministic engine takes over and the response says so.
    """
    resume = await _get_owned_resume(session, resume_id, user)
    if not resume.extracted_text.strip():
        raise AppError("empty_resume", "Add résumé content before requesting suggestions.", 422)

    scan_row = (
        await session.execute(
            select(ResumeScan)
            .where(ResumeScan.resume_id == resume.id)
            .order_by(ResumeScan.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    row = await suggestion_service.build_suggestions(
        settings=_settings(request),
        client=_gemini(request),
        resume=resume,
        scan_row=scan_row,
        jd_text=scan_row.jd_text if scan_row is not None else "",
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)

    return _response(row, resume.id)


@router.get("/{resume_id}/suggestions", response_model=SuggestionsResponse)
async def latest_suggestions(
    session: SessionDep,
    user: StudentUser,
    resume_id: uuid.UUID,
) -> SuggestionsResponse:
    resume = await _get_owned_resume(session, resume_id, user)
    row = (
        await session.execute(
            select(AiSuggestion)
            .where(AiSuggestion.resume_id == resume.id)
            .order_by(AiSuggestion.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if row is None:
        raise not_found("No suggestions found for this résumé")
    return _response(row, resume.id)


@router.post(
    "/{resume_id}/suggestions/{suggestion_id}/feedback",
    response_model=SuggestionFeedbackResponse,
)
async def record_feedback(
    session: SessionDep,
    user: StudentUser,
    resume_id: uuid.UUID,
    suggestion_id: uuid.UUID,
    payload: SuggestionFeedbackRequest,
) -> SuggestionFeedbackResponse:
    """Record whether the student applied or dismissed one suggestion.

    ``suggestion_key`` is the per-suggestion identifier returned alongside each
    suggestion. Repeating feedback updates the existing row instead of appending,
    so a student toggling twice cannot inflate the acceptance rate.
    """
    resume = await _get_owned_resume(session, resume_id, user)
    row = await session.get(AiSuggestion, suggestion_id)
    if row is None or row.resume_id != resume.id:
        raise not_found("Suggestion batch not found")

    key = payload.suggestion_key
    target = next((item for item in row.suggestions_json if item.get("key") == key), None)
    if target is None:
        raise not_found("Suggestion not found in this batch")

    existing = (
        await session.execute(
            select(SuggestionFeedback).where(
                SuggestionFeedback.suggestion_id == row.id,
                SuggestionFeedback.suggestion_key == key,
            )
        )
    ).scalar_one_or_none()

    if existing is None:
        session.add(
            SuggestionFeedback(
                id=uuid.uuid4(),
                suggestion_id=row.id,
                student_id=user.id,
                suggestion_key=key,
                kind=str(target.get("kind", "rewrite_bullet")),
                status=payload.status,
            )
        )
    else:
        existing.status = payload.status
        existing.updated_at = datetime.now(UTC)

    await session.commit()

    counts = (
        await session.execute(
            select(SuggestionFeedback.status, func.count())
            .join(AiSuggestion, AiSuggestion.id == SuggestionFeedback.suggestion_id)
            .where(AiSuggestion.resume_id == resume.id)
            .group_by(SuggestionFeedback.status)
        )
    ).all()
    tally = {status: int(count) for status, count in counts}

    return SuggestionFeedbackResponse(
        suggestion_key=key,
        status=payload.status,
        accepted_so_far=tally.get("applied", 0),
        dismissed_so_far=tally.get("dismissed", 0),
    )


@admin_router.get("/metrics/suggestions", response_model=SuggestionMetrics)
async def suggestion_metrics(
    session: SessionDep,
    _: Annotated[CurrentUser, Depends(require_roles("admin"))],
) -> SuggestionMetrics:
    """Acceptance metrics for the ATS lead (admin only)."""
    rows = (await session.execute(select(AiSuggestion))).scalars().all()

    total = grounded = partial = rejected = 0
    applied = dismissed = 0
    by_kind: dict[str, int] = {}

    for row in rows:
        total += 1
        if row.grounding_status == "grounded":
            grounded += 1
        elif row.grounding_status == "partially_grounded":
            partial += 1
        else:
            rejected += 1
        for item in row.suggestions_json:
            kind = str(item.get("kind", "unknown"))
            by_kind[kind] = by_kind.get(kind, 0) + 1

    feedback = (
        await session.execute(
            select(SuggestionFeedback.status, func.count()).group_by(SuggestionFeedback.status)
        )
    ).all()
    tally = {status: int(count) for status, count in feedback}
    applied = tally.get("applied", 0)
    dismissed = tally.get("dismissed", 0)

    verdicts = applied + dismissed
    return SuggestionMetrics(
        batches=total,
        grounded=grounded,
        partially_grounded=partial,
        rejected=rejected,
        applied=applied,
        dismissed=dismissed,
        acceptance_rate=round(applied / verdicts, 3) if verdicts else None,
        by_kind=by_kind,
    )
