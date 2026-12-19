"""Contracts for AI-assisted résumé suggestions and their grounding verdicts."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

GroundingStatus = Literal["grounded", "partially_grounded", "rejected"]

SuggestionStatus = Literal["applied", "dismissed"]

SuggestionKind = Literal[
    "rewrite_bullet",
    "add_metric",
    "strengthen_verb",
    "add_section",
    "keyword_gap",
    "tighten_wording",
]


class SuggestedChange(BaseModel):
    """One proposed edit, plus the evidence that keeps it honest.

    ``original`` must be text that actually appears in the résumé and
    ``evidence`` must quote spans from the résumé. Both are re-verified by the
    grounding validator, so a model cannot smuggle in an invented fact.
    """

    kind: SuggestionKind
    section: str
    original: str = Field(default="", max_length=2_000)
    proposed: str = Field(min_length=1, max_length=2_000)
    rationale: str = Field(default="", max_length=500)
    evidence: list[str] = Field(default_factory=list, max_length=20)


class GroundingIssue(BaseModel):
    """Why a suggestion was flagged or rejected."""

    kind: SuggestionKind
    code: str
    message: str
    ungrounded_terms: list[str] = Field(default_factory=list)


class GroundedSuggestion(BaseModel):
    """A suggestion after validation, with its individual verdict."""

    key: str = ""
    kind: SuggestionKind
    section: str
    original: str
    proposed: str
    rationale: str = ""
    evidence: list[str] = Field(default_factory=list)
    status: GroundingStatus = "grounded"
    issues: list[GroundingIssue] = Field(default_factory=list)


class SuggestionsResponse(BaseModel):
    """Result of a suggestion request.

    ``fallback`` is True when the deterministic engine produced the result
    because AI was unavailable, unconfigured, or failed validation. The client
    renders ``notice`` verbatim so the student knows why the text differs.
    """

    id: str
    resume_id: str
    scan_id: str | None = None
    source: Literal["ai", "rules"]
    model: str | None = None
    prompt_version: str | None = None
    engine_version: str
    grounding_status: GroundingStatus
    grounding_summary: dict[str, Any] = Field(default_factory=dict)
    suggestions: list[GroundedSuggestion] = Field(default_factory=list)
    fallback: bool = False
    notice: str | None = None
    created_at: str


class SuggestionFeedbackRequest(BaseModel):
    """Student verdict on one suggestion, used for ATS quality metrics."""

    suggestion_key: str = Field(min_length=1, max_length=64)
    status: SuggestionStatus


class SuggestionFeedbackResponse(BaseModel):
    suggestion_key: str
    status: SuggestionStatus
    accepted_so_far: int
    dismissed_so_far: int


class SuggestionMetrics(BaseModel):
    """Aggregate quality signals for the ATS lead."""

    batches: int
    grounded: int
    partially_grounded: int
    rejected: int
    applied: int
    dismissed: int
    acceptance_rate: float | None = None
    by_kind: dict[str, int] = Field(default_factory=dict)
