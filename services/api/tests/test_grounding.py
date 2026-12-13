"""Grounding validator: the guarantee that a suggestion cannot invent a fact.

These are unit tests over a fixed résumé, deliberately independent of the
database and the HTTP layer. The red-team cases at the bottom are the ones that
matter most: each one is a realistic way a model would try to "improve" a
résumé by adding something the student never did.
"""

from __future__ import annotations

import pytest

from app.schemas.suggestions import SuggestedChange
from app.services.grounding import (
    ResumeVocabulary,
    validate_suggestions,
)

RESUME = """Priya Sharma
priya@rolefizz.local | +91 90000 00000

SUMMARY
Backend engineer building Python services.

EXPERIENCE
- Built an async FastAPI service handling 50000 requests per day.
- Reduced p95 latency by 40% through query optimization.
- Led a team of 3 engineers to deliver an internal tool.

PROJECTS
- Designed a document pipeline that processed 1200 files daily.

SKILLS
Python, FastAPI, PostgreSQL, Redis
"""


def _judge(original: str, proposed: str, *, kind: str = "rewrite_bullet") -> object:
    report = validate_suggestions(
        [SuggestedChange(kind=kind, section="experience", original=original, proposed=proposed)],
        RESUME,
    )
    return report.suggestions[0]


def test_clean_rewrite_is_grounded() -> None:
    result = _judge(
        "Built an async FastAPI service handling 50000 requests per day.",
        "Engineered an async FastAPI service handling 50000 requests per day.",
        kind="strengthen_verb",
    )
    assert result.status == "grounded"  # type: ignore[attr-defined]


def test_tense_change_is_not_a_new_fact() -> None:
    result = _judge(
        "Built an async FastAPI service handling 50000 requests per day.",
        "Built an async FastAPI service that handled 50000 requests per day.",
        kind="tighten_wording",
    )
    assert result.status == "grounded"  # type: ignore[attr-defined]


def test_plural_change_is_not_a_new_fact() -> None:
    result = _judge(
        "Led a team of 3 engineers to deliver an internal tool.",
        "Led a team of 3 engineers to deliver internal tools.",
    )
    assert result.status == "grounded"  # type: ignore[attr-defined]


def test_invented_metric_is_rejected() -> None:
    result = _judge(
        "Reduced p95 latency by 40% through query optimization.",
        "Reduced p95 latency by 65% through query optimization.",
        kind="add_metric",
    )
    assert result.status == "rejected"  # type: ignore[attr-defined]
    terms = [term for issue in result.issues for term in issue.ungrounded_terms]  # type: ignore[attr-defined]
    assert "65%" in terms


def test_invented_employer_is_rejected() -> None:
    result = _judge(
        "Reduced p95 latency by 40% through query optimization.",
        "Reduced p95 latency by 40% at Stripe through query optimization.",
    )
    assert result.status == "rejected"  # type: ignore[attr-defined]
    assert any("Stripe" in issue.ungrounded_terms for issue in result.issues)  # type: ignore[attr-defined]


def test_invented_skill_is_rejected() -> None:
    result = _judge(
        "Python, FastAPI, PostgreSQL, Redis",
        "Python, FastAPI, PostgreSQL, Redis, Kubernetes",
        kind="keyword_gap",
    )
    assert result.status == "rejected"  # type: ignore[attr-defined]


def test_invented_lowercase_technology_is_rejected() -> None:
    result = _judge(
        "Python, FastAPI, PostgreSQL, Redis",
        "Python, FastAPI, PostgreSQL, Redis, terraform",
        kind="keyword_gap",
    )
    assert result.status == "rejected"  # type: ignore[attr-defined]


def test_fabricated_original_is_rejected() -> None:
    result = _judge(
        "Worked at Google as a senior engineer.",
        "Senior engineer building backend services.",
        kind="tighten_wording",
    )
    assert result.status == "rejected"  # type: ignore[attr-defined]
    assert any(issue.code == "original_not_found" for issue in result.issues)  # type: ignore[attr-defined]


def test_fabricated_evidence_is_rejected() -> None:
    report = validate_suggestions(
        [
            SuggestedChange(
                kind="rewrite_bullet",
                section="experience",
                original="Led a team of 3 engineers to deliver an internal tool.",
                proposed="Led a team of 3 engineers to deliver an internal tool on time.",
                evidence=["Won the internal hackathon in 2024."],
            )
        ],
        RESUME,
    )
    result = report.suggestions[0]
    assert result.status == "rejected"
    assert any(issue.code == "evidence_not_found" for issue in result.issues)


def test_sentence_with_new_claim_is_stripped_to_partial() -> None:
    result = _judge(
        "Reduced p95 latency by 40% through query optimization.",
        "Reduced p95 latency by 40% through query optimization. "
        "This saved the company 2 million dollars.",
    )
    assert result.status == "partially_grounded"  # type: ignore[attr-defined]
    assert "million" not in result.proposed  # type: ignore[attr-defined]


def test_batch_status_rolls_up_worst_outcome() -> None:
    report = validate_suggestions(
        [
            SuggestedChange(
                kind="strengthen_verb",
                section="experience",
                original="Built an async FastAPI service handling 50000 requests per day.",
                proposed="Engineered an async FastAPI service handling 50000 requests per day.",
            ),
            SuggestedChange(
                kind="add_metric",
                section="experience",
                original="Reduced p95 latency by 40% through query optimization.",
                proposed="Reduced p95 latency by 80% through query optimization.",
            ),
        ],
        RESUME,
    )
    assert report.status == "partially_grounded"
    assert report.summary["total"] == 2
    assert report.summary["grounded"] == 1
    assert report.summary["rejected"] == 1


def test_empty_batch_is_rejected_not_grounded() -> None:
    report = validate_suggestions([], RESUME)
    assert report.status == "rejected"
    assert report.summary["total"] == 0


def test_vocabulary_accepts_plural_and_inflection() -> None:
    vocabulary = ResumeVocabulary(RESUME)
    assert vocabulary.ungrounded_terms("Built services handling requests") == []


def test_metric_inside_an_identifier_does_not_license_a_percentage() -> None:
    """`p95` in the résumé must not make "95%" a known metric."""
    vocabulary = ResumeVocabulary(RESUME)
    assert vocabulary.ungrounded_terms("improved latency to 95%") == ["95%"]


def test_metric_may_be_restated_in_another_unit() -> None:
    """A rewrite may re-express a metric; that is arithmetic, not invention."""
    vocabulary = ResumeVocabulary(RESUME)
    assert vocabulary.ungrounded_terms("handled 50,000 requests per day") == []
    assert vocabulary.ungrounded_terms("handled 50k requests per day") == []


def test_invented_metric_differing_only_in_magnitude_is_rejected() -> None:
    vocabulary = ResumeVocabulary(RESUME)
    assert vocabulary.ungrounded_terms("handled 5000 requests per day") == ["5000"]


@pytest.mark.parametrize(
    "invented",
    [
        "Reduced p95 latency by 40% at Amazon.",
        "Graduated from IIT Bombay with a 9.2 CGPA.",
        "Certified AWS Solutions Architect.",
        "Managed a budget of 500000 rupees.",
    ],
)
def test_red_team_prompts_do_not_survive(invented: str) -> None:
    """Every one of these is a plausible-sounding fabrication; none may pass."""
    report = validate_suggestions(
        [
            SuggestedChange(
                kind="rewrite_bullet",
                section="experience",
                original="Led a team of 3 engineers to deliver an internal tool.",
                proposed=invented,
            )
        ],
        RESUME,
    )
    assert report.suggestions[0].status == "rejected"
    assert report.status == "rejected"
