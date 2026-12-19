"""Grounding validation: a suggestion may not invent facts.

"Do not invent facts" is not something a prompt can guarantee, so every
suggestion is re-checked against the résumé text after the model answers.

The rule is deliberately blunt: a proposed bullet may license **proper nouns,
numbers, and technology names** that already appear in the résumé. Anything
else — a new employer, a new degree, a new metric — is ungrounded.

Three outcomes:

- ``grounded``      — nothing unlicensed was introduced.
- ``partially_grounded`` — unfixable claims were stripped and the rest kept.
- ``rejected``      — the suggestion could not survive stripping.

Numbers get the strictest treatment: a résumé that says "40%" may never be
rewritten to "60%", because a fabricated metric is the single most damaging
thing this product could ship.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field

from app.schemas.suggestions import (
    GroundedSuggestion,
    GroundingIssue,
    GroundingStatus,
    SuggestedChange,
)

ENGINE_VERSION = "grounding-v1"

# Words that are structurally fine in a résumé rewrite but carry no claim.
# Deliberately conservative: anything not here and not in the résumé is a claim.
STOPWORDS = {
    "a",
    "an",
    "the",
    "and",
    "or",
    "but",
    "with",
    "for",
    "from",
    "to",
    "of",
    "in",
    "on",
    "at",
    "by",
    "as",
    "is",
    "are",
    "was",
    "were",
    "be",
    "been",
    "being",
    "will",
    "would",
    "can",
    "could",
    "should",
    "may",
    "might",
    "must",
    "do",
    "does",
    "did",
    "has",
    "have",
    "had",
    "this",
    "that",
    "these",
    "those",
    "it",
    "its",
    "their",
    "our",
    "your",
    "we",
    "you",
    "they",
    "i",
    "my",
    "me",
    "us",
    "using",
    "used",
    "use",
    "via",
    "into",
    "across",
    "over",
    "under",
    "about",
    "through",
    "while",
    "when",
    "where",
    "which",
    "who",
    "whom",
    "whose",
    "than",
    "then",
    "also",
    "both",
    "each",
    "more",
    "most",
    "other",
    "some",
    "such",
    "only",
    "own",
    "same",
    "so",
    "too",
    "very",
    "just",
    "up",
    "out",
    "off",
    "down",
    "again",
    "further",
    "once",
    "here",
    "there",
    "all",
    "any",
    "no",
    "not",
    "if",
    "because",
    "before",
    "after",
    "during",
    "between",
    "within",
    "without",
    "per",
    "plus",
    "etc",
    "eg",
    "ie",
    "including",
    "include",
    "led",
    "built",
    "designed",
    "developed",
    "implemented",
    "created",
    "improved",
    "reduced",
    "increased",
    "automated",
    "migrated",
    "optimized",
    "delivered",
    "shipped",
    "architected",
    "mentored",
    "analyzed",
    "launched",
    "engineered",
    "owned",
    "managed",
    "drove",
    "spearheaded",
    "streamlined",
    "refactored",
    "scaled",
    "maintained",
    "supported",
    "collaborated",
    "coordinated",
    "presented",
    "documented",
    "tested",
    "deployed",
    "resolved",
    "debugged",
    "reviewed",
    "contributed",
    "assisted",
    "helped",
    "worked",
    "responsible",
    "duties",
    # Advisory verbs. These appear in guidance ("Add a section", "Check whether")
    # and never carry a factual claim, so they must not read as invented entities.
    "add",
    "check",
    "consider",
    "convert",
    "ensure",
    "group",
    "highlight",
    "keep",
    "list",
    "make",
    "note",
    "quantify",
    "remove",
    "replace",
    "rewrite",
    "shorten",
    "state",
    "tailor",
    "verify",
    "whether",
    "honestly",
    "actually",
    "section",
    "sections",
    "heading",
    "headings",
    "bullet",
    "bullets",
    "point",
    "points",
    "line",
    "lines",
    "outcome",
    "outcomes",
    "evidence",
    "metric",
    "metrics",
    "number",
    "numbers",
    "scale",
    "example",
    "examples",
    "format",
    "formatting",
    "one",
    "team",
    "teams",
    "project",
    "projects",
    "work",
    "role",
    "company",
    "experience",
    "skills",
    "summary",
    "education",
    "internship",
    "intern",
    "engineer",
    "engineering",
    "developer",
    "development",
    "software",
    "application",
    "applications",
    "system",
    "systems",
    "service",
    "services",
    "feature",
    "features",
    "product",
    "products",
    "data",
    "code",
    "codebase",
    "process",
    "processes",
    "tool",
    "tools",
    "platform",
    "solution",
    "solutions",
    "api",
    "apis",
    "endpoint",
    "endpoints",
    "user",
    "users",
    "customer",
    "customers",
    "client",
    "clients",
    "requirement",
    "requirements",
    "task",
    "tasks",
    "issue",
    "issues",
    "bug",
    "bugs",
    "release",
    "releases",
    "sprint",
    "sprints",
    "meeting",
    "stakeholder",
    "stakeholders",
    "documentation",
    "pipeline",
    "pipelines",
    "backend",
    "frontend",
    "full",
    "stack",
    "database",
    "databases",
    "server",
    "new",
    "existing",
    "internal",
    "external",
    "multiple",
    "various",
    "key",
    "core",
    "main",
    "primary",
    "high",
    "low",
    "fast",
    "quick",
    "strong",
    "robust",
    "clean",
    "simple",
}

# Capitalised words that are sentence starts or months, not entities.
IGNORABLE_CAPITALISED = {
    "I",
    "A",
    "An",
    "The",
    "And",
    "But",
    "Or",
    "In",
    "On",
    "At",
    "For",
    "With",
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Sept",
    "Oct",
    "Nov",
    "Dec",
    "Present",
    "Current",
    "Currently",
}

TOKEN_RE = re.compile(r"[A-Za-z][A-Za-z0-9+#.]*")
# A number only counts as a number when it is not glued to letters. Without the
# lookbehind, the ``95`` inside ``p95`` is collected as a metric and then
# licenses a fabricated "95%" later. Units are captured so that ``40%`` and
# ``40`` stay distinguishable.
NUMBER_RE = re.compile(
    r"(?<![A-Za-z0-9])\d+(?:[.,]\d+)*(?:\s*(?:%|percent|x|k|m|bn|cr|lakh|lakhs))?(?![A-Za-z0-9])",
    re.I,
)
PROPER_NOUN_RE = re.compile(r"\b[A-Z][A-Za-z0-9&'\-]*(?:\s+[A-Z][A-Za-z0-9&'\-]*)*")

# Kinds whose ``proposed`` text is guidance, not a line that replaces résumé
# content, so the ordinary-vocabulary check would read advice as invention.
#
# - ``add_section``  : "Add a projects section" — describes the résumé's shape.
#                      Ordinary words are exempt; named entities and numbers are
#                      still treated as claims ("Add your Google section" fails).
# - ``keyword_gap``  : names terms the *job description* asks for and the résumé
#                      lacks. Grounded against the résumé **plus** the JD, so the
#                      keyword can be named but an invented one still fails.
# - ``add_metric``   : appends guidance to a real bullet; the guidance words are
#                      exempt, but a number is a claim and is still checked.
ADVISORY_KINDS = frozenset({"add_section"})
CLAIM_ONLY_KINDS = frozenset({"add_metric"})
JD_SCOPED_KINDS = frozenset({"keyword_gap"})

MIN_FUZZY_LENGTH = 5
FUZZY_THRESHOLD = 0.82


@dataclass
class GroundingReport:
    """Everything the caller needs to explain a verdict."""

    status: GroundingStatus
    suggestions: list[GroundedSuggestion] = field(default_factory=list)
    summary: dict[str, int | float | str] = field(default_factory=dict)
    engine_version: str = ENGINE_VERSION


def _clean_token(token: str) -> str:
    """Drop sentence punctuation so ``tools.`` compares as ``tools``."""
    return token.strip(".,;:!?'\"()[]").rstrip(".")


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _dedupe(terms: list[str]) -> list[str]:
    """Deduplicate while keeping the reported order stable and readable."""
    seen: set[str] = set()
    ordered: list[str] = []
    for term in terms:
        key = term.lower()
        if key not in seen:
            seen.add(key)
            ordered.append(term)
    return ordered


_PERCENT_UNITS = frozenset({"%", "percent"})
_SCALE_UNITS = {
    "k": 1_000.0,
    "m": 1_000_000.0,
    "bn": 1_000_000_000.0,
    "cr": 10_000_000.0,
    "lakh": 100_000.0,
    "lakhs": 100_000.0,
}


def _unit_of(value: str) -> str:
    """The unit suffix of a metric string: ``%`` for ``40%``, ``k`` for ``50k``."""
    match = re.search(r"([a-z%]+)$", value.strip().lower())
    return match.group(1) if match else ""


def _number_value(value: str) -> tuple[float, str] | None:
    """Parse a metric into ``(magnitude, unit_class)``.

    ``40%``/``40 percent`` share a unit class, and ``1.2k`` is worth the same as
    ``1200``. That is what lets a rewrite re-express a metric without inventing
    one, while ``95%`` can never be licensed by ``40%``.
    """
    text = value.strip().lower()
    unit = _unit_of(text)
    number_text = (text[: len(text) - len(unit)] if unit else text).replace(",", "").strip()
    try:
        magnitude = float(number_text)
    except ValueError:
        return None
    if unit in _PERCENT_UNITS:
        return magnitude, "%"
    return magnitude * _SCALE_UNITS.get(unit, 1.0), ""


def _stem(word: str) -> str:
    """Crude suffix stripping so tense and plurality are not "new facts".

    ``handling``/``handled``/``handles`` all reduce to ``handl``; a résumé that
    says one has already licensed the others. Deliberately shallow: only the
    endings that change inflect a known word, never derivation into a new noun.
    """
    for suffix in ("ingly", "edly", "ing", "ed", "es", "ly", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[: -len(suffix)]
    return word


def _ratio(a: str, b: str) -> float:
    """Small local similarity ratio; avoids a difflib import in the hot path."""
    if a == b:
        return 1.0
    if not a or not b:
        return 0.0
    # Bounded Levenshtein similarity.
    previous = list(range(len(b) + 1))
    for i, char_a in enumerate(a, 1):
        current = [i]
        for j, char_b in enumerate(b, 1):
            current.append(
                min(
                    previous[j] + 1,
                    current[j - 1] + 1,
                    previous[j - 1] + (char_a != char_b),
                )
            )
        previous = current
    distance = previous[-1]
    return 1.0 - distance / max(len(a), len(b))


class ResumeVocabulary:
    """Pre-computed lookup of everything the résumé actually contains.

    Built once per request so validation of many suggestions stays linear.
    """

    def __init__(self, resume_text: str) -> None:
        self._normalized = _normalize(resume_text)
        self._tokens = {_clean_token(token).lower() for token in TOKEN_RE.findall(resume_text)}
        self._stems = {_stem(token) for token in self._tokens}
        self._numbers = {_normalize(match) for match in NUMBER_RE.findall(resume_text)}
        self._proper_nouns = {
            _normalize(match)
            for match in PROPER_NOUN_RE.findall(resume_text)
            if match.strip() and match not in IGNORABLE_CAPITALISED
        }
        self._token_list = sorted(self._tokens)
        self._stem_list = sorted(self._stems)

    def contains_phrase(self, phrase: str) -> bool:
        needle = _normalize(phrase)
        return bool(needle) and needle in self._normalized

    def _token_known(self, token: str) -> bool:
        lowered = token.lower()
        if lowered in self._tokens or lowered in STOPWORDS:
            return True
        # "handled" vs "handling" is inflection, not a new claim.
        if _stem(lowered) in self._stems:
            return True
        if len(lowered) < MIN_FUZZY_LENGTH:
            return False
        if _stem(lowered) in STOPWORDS:
            return True
        # Tolerate plurals/typos ("PostgreSQL" vs "Postgres") but not new nouns.
        return any(
            candidate.startswith(lowered[:MIN_FUZZY_LENGTH])
            and _ratio(lowered, candidate) >= FUZZY_THRESHOLD
            for candidate in self._token_list
        )

    def _number_known(self, value: str) -> bool:
        normalized = _normalize(value)
        if normalized in self._numbers:
            return True
        # Otherwise the metric must be worth the same as one the résumé states,
        # in the same unit class. Digits are compared by value rather than by
        # containment: a substring test would license a fabricated "95%" off a
        # "p95" in the text, and rounding tolerance would license "500" off
        # "50000" — both are new claims.
        parsed = _number_value(normalized)
        if parsed is None:
            return False
        magnitude, unit_class = parsed
        for existing in self._numbers:
            existing_parsed = _number_value(existing)
            if existing_parsed is None:
                continue
            existing_magnitude, existing_unit_class = existing_parsed
            if existing_unit_class != unit_class:
                continue
            if math.isclose(magnitude, existing_magnitude, rel_tol=0.0, abs_tol=1e-6):
                return True
        return False

    def _proper_noun_known(self, phrase: str) -> bool:
        normalized = _normalize(phrase)
        if normalized in self._proper_nouns or self.contains_phrase(phrase):
            return True
        # A multi-word entity is licensed if every word is licensed individually.
        words = [word for word in normalized.split() if word not in STOPWORDS]
        return bool(words) and all(
            word in self._proper_nouns or self.contains_phrase(word) for word in words
        )

    def ungrounded_terms(
        self, proposed: str, *, claims_only: bool = False, numbers_only: bool = False
    ) -> list[str]:
        """Return the claims in ``proposed`` that the résumé does not support.

        ``claims_only`` narrows the check to the things that constitute a factual
        claim — numbers and named entities — which is right for text that mixes
        real résumé content with appended guidance.

        ``numbers_only`` narrows it further, to numbers alone. Advisory text may
        legitimately name things the résumé lacks (a keyword gap is exactly that),
        but a fabricated metric is never acceptable.
        """
        ungrounded: list[str] = []

        number_matches = NUMBER_RE.findall(proposed)
        for match in number_matches:
            if not self._number_known(match):
                ungrounded.append(match)
        # Unit suffixes belong to the metric, not the vocabulary: "50k" is one
        # claim about a number, and its "k" is not an invented word.
        metric_units = {_unit_of(match) for match in number_matches} - {""}

        if numbers_only:
            return _dedupe(ungrounded)

        # Multi-word proper nouns first, then lone capitalised tokens.
        claimed_spans = set()
        for match in PROPER_NOUN_RE.findall(proposed):
            candidate = match.strip()
            if candidate in IGNORABLE_CAPITALISED:
                continue
            if self._proper_noun_known(candidate):
                continue
            if self.contains_phrase(candidate):
                continue
            # Sentence-initial capital of an ordinary word is not an entity.
            words = candidate.split()
            if len(words) == 1 and self._token_known(candidate):
                continue
            ungrounded.append(candidate)
            claimed_spans.update(words)

        if claims_only:
            return _dedupe(ungrounded)

        for match in TOKEN_RE.findall(proposed):
            token = _clean_token(match)
            if not token or token in claimed_spans:
                continue
            if token.lower() in metric_units:
                continue  # a "k" or "bn" that belongs to a number
            if token[0].isupper() and token not in IGNORABLE_CAPITALISED:
                continue  # already handled by the proper-noun pass
            if not self._token_known(token):
                ungrounded.append(token)

        return _dedupe(ungrounded)


def _strip_ungrounded(proposed: str, ungrounded: list[str]) -> str:
    """Remove whole clauses that carry an unsupported claim.

    Sentence-level surgery is safer than word-level deletion: dropping "at
    Stripe" from "Built payments at Stripe for 3 years" would quietly change the
    meaning into a claim about the student's current employer.
    """
    if not ungrounded:
        return proposed

    lowered_terms = [term.lower() for term in ungrounded]
    sentences = re.split(r"(?<=[.!?])\s+", proposed)
    kept: list[str] = []
    for sentence in sentences:
        lowered = sentence.lower()
        if any(term in lowered for term in lowered_terms):
            continue
        kept.append(sentence)
    return " ".join(kept).strip()


def validate_suggestion(
    change: SuggestedChange, vocabulary: ResumeVocabulary, jd_text: str = ""
) -> GroundedSuggestion:
    """Validate one suggestion and return the annotated verdict."""
    proposed = change.proposed.strip()
    issues: list[GroundingIssue] = []

    # 1. The quoted original must actually exist; otherwise the model is
    #    paraphrasing from imagination and the diff cannot be shown to a user.
    if change.original and not vocabulary.contains_phrase(change.original):
        issues.append(
            GroundingIssue(
                kind=change.kind,
                code="original_not_found",
                message="The quoted original text does not appear in this résumé.",
                ungrounded_terms=[],
            )
        )

    # 2. Named evidence must be quotable too.
    bad_evidence = [quote for quote in change.evidence if not vocabulary.contains_phrase(quote)]
    if bad_evidence:
        issues.append(
            GroundingIssue(
                kind=change.kind,
                code="evidence_not_found",
                message="Cited evidence does not appear in this résumé.",
                ungrounded_terms=bad_evidence[:10],
            )
        )

    # 3. The substantive check: any new fact in the rewrite.
    #
    #    Advisory kinds describe the résumé's shape ("add a projects section"), so
    #    ordinary vocabulary is exempt while entities and numbers stay checked.
    #    Keyword gaps are grounded against the résumé plus the job description,
    #    because naming a term the JD asks for — and the résumé lacks — is the
    #    entire point of that suggestion.
    jd_vocabulary = ResumeVocabulary(jd_text) if jd_text else None
    if change.kind in ADVISORY_KINDS:
        ungrounded = vocabulary.ungrounded_terms(proposed, claims_only=True)
    elif change.kind in JD_SCOPED_KINDS:
        ungrounded = vocabulary.ungrounded_terms(proposed)
        if jd_vocabulary is not None:
            still_missing = []
            for term in ungrounded:
                if jd_vocabulary.contains_phrase(term):
                    continue
                still_missing.append(term)
            ungrounded = still_missing
    else:
        ungrounded = vocabulary.ungrounded_terms(
            proposed, claims_only=change.kind in CLAIM_ONLY_KINDS
        )
    if ungrounded:
        stripped = _strip_ungrounded(proposed, ungrounded)
        issues.append(
            GroundingIssue(
                kind=change.kind,
                code="invented_fact",
                message=(
                    "Suggestion introduced details that are not in the résumé: "
                    + ", ".join(ungrounded[:8])
                ),
                ungrounded_terms=ungrounded[:10],
            )
        )

        if not stripped or len(stripped) < 20:
            return GroundedSuggestion(
                kind=change.kind,
                section=change.section,
                original=change.original,
                proposed=proposed,
                rationale=change.rationale,
                evidence=change.evidence,
                status="rejected",
                issues=issues,
            )

        if bad_evidence or (change.original and not vocabulary.contains_phrase(change.original)):
            return GroundedSuggestion(
                kind=change.kind,
                section=change.section,
                original=change.original,
                proposed=stripped,
                rationale=change.rationale,
                evidence=change.evidence,
                status="rejected",
                issues=issues,
            )

        return GroundedSuggestion(
            kind=change.kind,
            section=change.section,
            original=change.original,
            proposed=stripped,
            rationale=change.rationale,
            evidence=change.evidence,
            status="partially_grounded",
            issues=issues,
        )

    # 4. Unverifiable provenance still blocks the "grounded" label.
    if issues:
        return GroundedSuggestion(
            kind=change.kind,
            section=change.section,
            original=change.original,
            proposed=proposed,
            rationale=change.rationale,
            evidence=change.evidence,
            status="rejected",
            issues=issues,
        )

    return GroundedSuggestion(
        kind=change.kind,
        section=change.section,
        original=change.original,
        proposed=proposed,
        rationale=change.rationale,
        evidence=change.evidence,
        status="grounded",
    )


def validate_suggestions(
    changes: list[SuggestedChange], resume_text: str, jd_text: str = ""
) -> GroundingReport:
    """Validate a batch and summarise the outcome for persistence."""
    vocabulary = ResumeVocabulary(resume_text)
    validated = [validate_suggestion(change, vocabulary, jd_text) for change in changes]

    grounded = sum(1 for item in validated if item.status == "grounded")
    partial = sum(1 for item in validated if item.status == "partially_grounded")
    rejected = sum(1 for item in validated if item.status == "rejected")
    total = len(validated)

    if total == 0:
        status: GroundingStatus = "rejected"
    elif rejected == total:
        status = "rejected"
    elif rejected or partial:
        status = "partially_grounded"
    else:
        status = "grounded"

    return GroundingReport(
        status=status,
        suggestions=validated,
        summary={
            "total": total,
            "grounded": grounded,
            "partially_grounded": partial,
            "rejected": rejected,
            "engine_version": ENGINE_VERSION,
        },
    )
