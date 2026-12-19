-- 0012: Phase 2 — suggestion provenance and accept/reject metrics
--
-- `ai_suggestions` already stores the suggestions themselves. Phase 2 adds the
-- metadata needed to explain where a batch came from (model vs deterministic
-- rules, prompt/engine version, whether it was a fallback) and a per-suggestion
-- feedback table so the ATS lead can measure acceptance rates.

ALTER TABLE ai_suggestions
    ADD COLUMN engine_version text NOT NULL DEFAULT 'grounding-v1',
    ADD COLUMN source text NOT NULL DEFAULT 'ai'
        CHECK (source IN ('ai', 'rules')),
    ADD COLUMN fallback boolean NOT NULL DEFAULT false,
    ADD COLUMN notice text,
    ADD COLUMN grounding_summary jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX ai_suggestions_source_idx ON ai_suggestions (source, created_at DESC);

CREATE TABLE suggestion_feedback (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    suggestion_id uuid NOT NULL REFERENCES ai_suggestions (id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    -- Stable position + kind of the suggestion inside ai_suggestions.suggestions_json.
    suggestion_key text NOT NULL,
    kind text NOT NULL,
    status text NOT NULL CHECK (status IN ('applied', 'dismissed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (suggestion_id, suggestion_key)
);

CREATE INDEX suggestion_feedback_suggestion_idx ON suggestion_feedback (suggestion_id);
CREATE INDEX suggestion_feedback_student_idx ON suggestion_feedback (student_id, created_at DESC);

CREATE TRIGGER suggestion_feedback_set_updated_at
BEFORE UPDATE ON suggestion_feedback
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Migration 0010 enabled RLS on the tables that existed then; new tables must
-- opt in explicitly or they silently lose the deny-all safety net.
ALTER TABLE suggestion_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_suggestions ENABLE ROW LEVEL SECURITY;
