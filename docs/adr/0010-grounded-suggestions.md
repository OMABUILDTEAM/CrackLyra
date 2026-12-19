# 0010 — Grounded suggestions: validate the model, never trust it

- Status: Accepted
- Date: 2026-12-14

## Context

Phase 2 adds résumé intelligence on top of the Phase 1 scan. The product's
promise to a student is narrow and non-negotiable: **the tool may rewrite what
is already there, but it may never add a fact.** An ATS row that invents
"reduced latency by 65%" or "worked at Stripe" is worse than no suggestion at
all — it gets the student rejected in an interview, and it destroys trust in
every other finding the product makes.

A language model cannot be prompted into that guarantee. Instructions reduce the
rate; they do not bound it. So the guarantee has to live in code that runs after
the model, on every suggestion, with no bypass.

Two smaller constraints shaped the design:

- The scan is the product's first working moment. It must not fail because a
  third-party provider is slow, rate-limited, or misconfigured.
- Local development and CI must run with no API key at all.

## Decision

**Every suggestion passes a post-hoc lexical grounding validator before it can
be persisted or returned** (`app/services/grounding.py`). This is the only path
to the database.

### The validator

Built once per request from the résumé's own text (`ResumeVocabulary`), it
checks each proposal for four things:

1. **The quoted original exists.** If `original` is not a phrase in the résumé,
   the model is paraphrasing from imagination — the diff cannot be shown, so the
   suggestion is rejected (`original_not_found`).
2. **Cited evidence exists.** Any span in `evidence` must appear in the résumé
   (`evidence_not_found`).
3. **No new numbers.** A metric is licensed only when its *value* matches one in
   the résumé, in the same unit class. `40%` → `40 percent` and `1.2k` → `1200`
   are arithmetic; `95%` off a `p95` in the text is a fabrication. Tokens glued
   to letters are not numbers, so `p95` never licenses `95`.
4. **No new named entities or vocabulary.** Proper nouns, technologies, and
   employer-like tokens must already be present. Matching is morphology-tolerant
   (`handle`/`handled`/`handling` share a stem) so tense and plural changes are
   not mistaken for invented facts, while a genuinely new noun still fails.

**Sentence-level rescue.** If only part of a proposal is unsupported, the
offending sentence is stripped and the remainder is kept as
`partially_grounded`. There is no word-level surgery: deleting "at Stripe" from
"Built payments at Stripe for 3 years" would silently change the claim rather
than remove it. If nothing survives, the suggestion is `rejected` and dropped.

**Per-kind policy, because advice is not a claim.** `add_section` describes the
résumé's shape ("add a projects section"), and `keyword_gap` names what the job
description asks for and the résumé lacks — naming an absent term is the point.
Those are checked against the résumé plus the JD for entities and numbers, and
`add_metric` is checked for numbers only.

**The verdict is persisted, not recomputed.** `ai_suggestions.grounding_status`
and `grounding_summary` record what happened, so an audit can answer "how often
does the model try to invent something?" without re-running the model.

### The fallback

`app/services/rules.py` is a deterministic engine that is structurally incapable
of emitting a claim. It only produces:

- mechanical rewrites of existing bullets (weak phrase → action verb),
- structural observations (missing sections, no bullets, no metrics),
- conditional prompts ("check whether you can honestly add X") that supply no
  number and assert nothing.

Rule output goes through the **same** validator. If a rule's wording trips it,
that is a rule bug, and the report says so instead of hiding it.

### Degradation

AI is used when `GEMINI_API_KEY` is set and returns usable suggestions. Anything
else — no key, timeout, 5xx, safety block, malformed JSON, or *all suggestions
rejected by grounding* — falls through to the rules engine and sets
`fallback: true` plus a `notice` explaining the downgrade. The endpoint returns
200 with useful findings in every one of those cases. A `CircuitBreaker`
(5 consecutive failures → skip for 60s) keeps a dead provider from costing every
request its timeout budget.

## Consequences

- The "never invents facts" claim is enforced by a testable function, not by a
  prompt. Red-team cases (invented employer, metric, certification, degree) are
  unit tests.
- Some true suggestions are lost: the validator is deliberately conservative on
  vocabulary, and phrasing that renames a project will be rejected. That
  trade-off is correct — a missing suggestion costs nothing, a fabricated one
  costs the user the job.
- The AI path is optional at every layer, so CI runs with no key and no network.
- Grounding is lexical, not semantic. It cannot detect a *rephrasing* that
  changes meaning while reusing the same words. Mitigation is that rewrites are
  shown to the student as an explicit diff they must accept; nothing is applied
  automatically.
- `ai_suggestions` grows one row per request; retention is a later concern, not
  a correctness one.

## Alternatives considered

- **Trust structured output + a strict system prompt.** Already measured as
  insufficient; the schema constrains shape, not truth.
- **A second model as a judge.** Non-deterministic, costs two calls, and can be
  talked out of a verdict. It also cannot be run in CI without a key.
- **Retrieval / embedding similarity to score grounding.** Fuzzy scores produce
  fuzzy guarantees; exact containment can be reasoned about and unit-tested.
- **Reject the whole batch if any suggestion fails.** One bad line would discard
  good advice; partial acceptance with a reported status is more useful and keeps
  the failure visible in metrics.
- **Return 503 when the provider is down.** Turns an optional enhancement into an
  outage, and the deterministic engine already covers the use case.
