"""Deterministic, ground-truth suggestions derived from the scan itself.

This is the fallback path, and it is intentionally not a worse version of the
AI. It makes no claims at all: every suggestion it emits is either a structural
observation ("this section is missing"), a mechanical rewrite of text that is
already there (weak phrase → action verb), or a prompt for the student to supply
a number only they know.

That difference matters. The AI path can be wrong; this one cannot invent a
fact, because it never writes new content into the résumé.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from app.schemas.suggestions import SuggestedChange

ENGINE_VERSION = "rules-v1"

# Weak phrasing → replacement verb. Only a wording change, never a new claim.
VERB_UPGRADES = {
    "responsible for": "Owned",
    "worked on": "Built",
    "helped with": "Contributed to",
    "duties included": "Delivered",
    "assisted with": "Supported",
    "in charge of": "Led",
    "tasked with": "Delivered",
}

WEAK_ADJECTIVES = (
    "team player",
    "hard working",
    "hard-working",
    "detail oriented",
    "detail-oriented",
    "go-getter",
)

SECTION_ADVICE = {
    "contact": (
        "Add a contact line",
        "Recruiters and ATS parsers both look for an email and phone number. "
        "Add them under your name.",
    ),
    "summary": (
        "Add a two-line summary",
        "A short summary states your target role and strongest evidence, which "
        "gives the scanner and the reader a frame for the rest.",
    ),
    "experience": (
        "Add an experience or internship section",
        "List internships, part-time work, or open-source contributions with "
        "dates and what you actually built.",
    ),
    "education": (
        "Add an education section",
        "Include your degree, college, and graduation year — many ATS filters "
        "match on these fields directly.",
    ),
    "skills": (
        "Add a skills section",
        "Group the languages, frameworks, and tools you can defend in an "
        "interview. Keyword matching reads this section first.",
    ),
    "projects": (
        "Add a projects section",
        "For early-career candidates, projects often carry more signal than "
        "work history. Include what you built and the outcome.",
    ),
}

BULLET_RE = re.compile(r"^\s*(?:[-•*·]|\d+[.)])\s+(.*)$", re.MULTILINE)


@dataclass
class RuleContext:
    """Everything the rules need, computed once from the scan payload."""

    resume_text: str
    readability: dict[str, Any] = field(default_factory=dict)
    sections: dict[str, Any] = field(default_factory=dict)
    jd_match: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_scan(cls, resume_text: str, scan: dict[str, Any] | None) -> RuleContext:
        scan = scan or {}
        return cls(
            resume_text=resume_text,
            readability=scan.get("readability") or {},
            sections=scan.get("sections") or {},
            jd_match=scan.get("jd_match") or {},
        )

    def bullets(self) -> list[str]:
        return [match.strip() for match in BULLET_RE.findall(self.resume_text) if match.strip()]


def _missing_section_suggestions(ctx: RuleContext) -> list[SuggestedChange]:
    missing = [name for name in (ctx.sections.get("missing") or []) if name in SECTION_ADVICE]
    suggestions: list[SuggestedChange] = []
    for section in missing:
        title, rationale = SECTION_ADVICE[section]
        suggestions.append(
            SuggestedChange(
                kind="add_section",
                section=section,
                original="",
                proposed=title,
                rationale=rationale,
                evidence=[],
            )
        )
    return suggestions


def _weak_phrase_suggestions(ctx: RuleContext) -> list[SuggestedChange]:
    """Rewrite weak phrasing inside the bullet it actually appears in."""
    suggestions: list[SuggestedChange] = []
    bullets = ctx.bullets()

    for phrase, verb in VERB_UPGRADES.items():
        for bullet in bullets:
            # Case-insensitive search so the original casing of the rest of the
            # line (FastAPI, PostgreSQL, …) survives untouched.
            match = re.search(re.escape(phrase), bullet, re.IGNORECASE)
            if match is None:
                continue
            rewritten = bullet[: match.start()] + verb + bullet[match.end() :]
            rewritten = rewritten.strip()
            rewritten = rewritten[:1].upper() + rewritten[1:]
            if rewritten == bullet.strip():
                continue
            suggestions.append(
                SuggestedChange(
                    kind="strengthen_verb",
                    section="experience",
                    original=bullet,
                    proposed=rewritten,
                    rationale=f'Replaces the passive phrase "{phrase}" with an action verb.',
                    evidence=[bullet],
                )
            )
            break
        if len(suggestions) >= 3:
            break

    for adjective in WEAK_ADJECTIVES:
        if adjective not in ctx.resume_text.lower():
            continue
        suggestions.append(
            SuggestedChange(
                kind="tighten_wording",
                section="summary",
                original="",
                proposed=f'Remove "{adjective}" and replace it with evidence.',
                rationale=(
                    "Unsupported self-descriptions take space without adding "
                    "signal. A concrete result does the same job better."
                ),
                evidence=[],
            )
        )
    return suggestions[:4]


def _metric_prompts(ctx: RuleContext) -> list[SuggestedChange]:
    """Ask for numbers on the strongest bullets — without supplying any."""
    if ctx.readability.get("metric_count", 0) > 0:
        return []
    suggestions: list[SuggestedChange] = []
    for bullet in ctx.bullets()[:3]:
        suggestions.append(
            SuggestedChange(
                kind="add_metric",
                section="experience",
                original=bullet,
                proposed=(
                    f"{bullet.rstrip('.')} — add the scale you actually worked at "
                    "(users, requests, files, hours saved)."
                ),
                rationale=(
                    "Measurable outcomes are the fastest credibility win, and only "
                    "you know the real numbers. This suggestion adds a blank, not a "
                    "number."
                ),
                evidence=[bullet],
            )
        )
    return suggestions


def _keyword_gap_suggestions(ctx: RuleContext) -> list[SuggestedChange]:
    """Flag JD keywords as things to verify, never as skills to claim."""
    missing = ctx.jd_match.get("missing") or []
    if not ctx.jd_match.get("provided") or not missing:
        return []
    keywords = ", ".join(missing[:8])
    return [
        SuggestedChange(
            kind="keyword_gap",
            section="skills",
            original="",
            proposed=f"Check whether you can honestly add: {keywords}",
            rationale=(
                "These terms appear in the job description but not in your résumé. "
                "Add only the ones you have actually used — a keyword you cannot "
                "defend in an interview costs more than it earns."
            ),
            evidence=[],
        )
    ]


def _bullet_structure_suggestions(ctx: RuleContext) -> list[SuggestedChange]:
    if ctx.readability.get("bullet_count", 0) >= 3:
        return []
    return [
        SuggestedChange(
            kind="rewrite_bullet",
            section="experience",
            original="",
            # No numerals or unexplained qualifiers: this is structural advice,
            # and a bare count would be indistinguishable from a fabricated
            # metric to the validator.
            proposed="Convert your experience into bullet points, one outcome each.",
            rationale=(
                "Paragraphs of experience are hard to scan and hard to score. One "
                "line per outcome reads faster for both a recruiter and a parser."
            ),
            evidence=[],
        )
    ]


def generate(ctx: RuleContext) -> list[SuggestedChange]:
    """All rule-based suggestions, ordered by expected impact."""
    suggestions: list[SuggestedChange] = []
    suggestions += _weak_phrase_suggestions(ctx)
    suggestions += _missing_section_suggestions(ctx)
    suggestions += _metric_prompts(ctx)
    suggestions += _keyword_gap_suggestions(ctx)
    suggestions += _bullet_structure_suggestions(ctx)

    # De-duplicate on (kind, proposed) so overlapping rules cannot repeat advice.
    seen: set[tuple[str, str]] = set()
    unique: list[SuggestedChange] = []
    for change in suggestions:
        key = (change.kind, change.proposed.strip().lower())
        if key in seen:
            continue
        seen.add(key)
        unique.append(change)
    return unique[:12]
