"""Deterministic fallback suggestions.

The property under test is not "the advice is good" — it is that the rule engine
**cannot** emit a claim. Every proposal is checked against the grounding
validator, which is exactly what the service does before persisting.
"""

from __future__ import annotations

from app.schemas.suggestions import SuggestedChange
from app.services import ats, rules
from app.services.grounding import validate_suggestions

RESUME = """Priya Sharma
priya@rolefizz.local | +91 90000 00000

SUMMARY
Responsible for backend services.

EXPERIENCE
- Worked on an async FastAPI service handling 50000 requests per day.
- Helped with query optimization for the reporting database.
- Tasked with migrating the internal tool to a new scheduler.

SKILLS
Python, FastAPI, PostgreSQL, Redis
"""

SPARSE_RESUME = """Priya Sharma
priya@rolefizz.local

EXPERIENCE
Responsible for backend services and various internal tools used by the team.
"""


def _scan(text: str, jd: str = "") -> dict:
    result = ats.scan(text, jd)
    return {
        "readability": result.readability,
        "sections": result.sections,
        "jd_match": result.jd_match,
        "estimated_score": result.estimated_score,
    }


def test_weak_phrases_are_rewritten_not_removed() -> None:
    context = rules.RuleContext.from_scan(RESUME, _scan(RESUME))
    suggestions = rules.generate(context)
    verbs = [item for item in suggestions if item.kind == "strengthen_verb"]

    assert verbs, "expected the passive phrasing to be rewritten"
    for item in verbs:
        assert item.original, "a rewrite must quote the line it changes"
        assert item.original in RESUME
        # The claim-bearing part of the line must survive intact, and the
        # original casing (FastAPI, not fastapi) must not be flattened.
        assert any(name in item.proposed for name in ("FastAPI", "optimization", "scheduler")), (
            item.proposed
        )


def test_metric_prompt_never_supplies_a_number() -> None:
    context = rules.RuleContext.from_scan(RESUME, _scan(RESUME))
    suggestions = [item for item in rules.generate(context) if item.kind == "add_metric"]
    for item in suggestions:
        # A number in the proposal would be a fabricated metric.
        assert not any(char.isdigit() for char in item.proposed), item.proposed


def test_missing_sections_produce_advice() -> None:
    context = rules.RuleContext.from_scan(SPARSE_RESUME, _scan(SPARSE_RESUME))
    suggestions = rules.generate(context)
    sections = {item.section for item in suggestions if item.kind == "add_section"}

    assert "projects" in sections
    assert "education" in sections


def test_keyword_gap_is_conditional_advice_not_a_claim() -> None:
    jd = "We need Kubernetes, Terraform and Go experience for this platform role."
    context = rules.RuleContext.from_scan(RESUME, _scan(RESUME, jd))
    gaps = [item for item in rules.generate(context) if item.kind == "keyword_gap"]

    assert gaps
    proposed = gaps[0].proposed.lower()
    assert "check whether" in proposed
    assert "only" in gaps[0].rationale.lower()

    # A keyword gap is grounded only because the JD asks for those terms.
    report = validate_suggestions(gaps, RESUME, jd)
    assert report.suggestions[0].status == "grounded"


def test_keyword_gap_naming_something_the_jd_never_asked_for_fails() -> None:
    jd = "We need Kubernetes and Terraform."
    report = validate_suggestions(
        [
            SuggestedChange(
                kind="keyword_gap",
                section="skills",
                original="",
                proposed="Check whether you can honestly add: blockchain",
            )
        ],
        RESUME,
        jd,
    )
    assert report.suggestions[0].status == "rejected"


def test_rules_output_survives_the_grounding_validator() -> None:
    """The service validates rules output too; nothing may be rejected."""
    jd = "We need Kubernetes, Terraform and Go experience for this platform role."
    for text, jd_text in ((RESUME, ""), (RESUME, jd), (SPARSE_RESUME, "")):
        context = rules.RuleContext.from_scan(text, _scan(text, jd_text))
        changes = rules.generate(context)
        assert changes
        report = validate_suggestions(changes, text, jd_text)
        rejected = [item for item in report.suggestions if item.status == "rejected"]
        assert not rejected, [(item.proposed, item.issues) for item in rejected]


def test_rules_are_deterministic() -> None:
    context = rules.RuleContext.from_scan(RESUME, _scan(RESUME))
    first = rules.generate(context)
    second = rules.generate(rules.RuleContext.from_scan(RESUME, _scan(RESUME)))
    assert [(item.kind, item.proposed) for item in first] == [
        (item.kind, item.proposed) for item in second
    ]


def test_no_duplicate_advice() -> None:
    context = rules.RuleContext.from_scan(SPARSE_RESUME, _scan(SPARSE_RESUME))
    keys = [(item.kind, item.proposed.strip().lower()) for item in rules.generate(context)]
    assert len(keys) == len(set(keys))
