/**
 * TypeScript mirrors of FastAPI schemas under `services/api/app/schemas/`.
 * Keep strictly aligned with `services/api/openapi.json`.
 */

export type Role = "student" | "interviewer" | "admin" | "college";

export interface HealthResponse {
  status: string;
  version: string;
}

export interface ReadyResponse {
  status: string;
  checks: {
    database: string;
  };
}

export interface MeResponse {
  id: string;
  role: Role;
  email: string;
  full_name: string | null;
  college_id: string | null;
}

export interface AdminWhoamiResponse {
  id: string;
  role: Role;
}

export interface ValidationFieldError {
  loc: string;
  msg: string;
  type: string;
}

export interface ErrorBody {
  code: string;
  message: string;
  details: Record<string, unknown> & {
    fields?: ValidationFieldError[];
    reason?: string;
  };
  request_id: string;
}

export interface ErrorEnvelope {
  error: ErrorBody;
}

export interface ResumeSummary {
  id: string;
  source_type: "upload" | "scratch" | string;
  created_at: string;
  updated_at: string;
  has_pdf: boolean;
  word_count: number;
}

export interface ResumeStructuredJson {
  summary?: string;
  experience?: string | string[];
  education?: string | string[];
  skills?: string | string[];
  projects?: string | string[];
  [key: string]: unknown;
}

export interface ResumeDetail extends ResumeSummary {
  extracted_text: string;
  structured_json: ResumeStructuredJson;
}

export interface ScratchResumeRequest {
  extracted_text: string;
  structured_json?: ResumeStructuredJson;
}

export interface ResumeUpdateRequest {
  extracted_text?: string;
  structured_json?: ResumeStructuredJson;
}

export interface ScanFinding {
  code: string;
  severity: string;
  message: string;
}

export interface ReadabilityResult {
  word_count: number;
  bullet_count: number;
  metric_count: number;
  action_verbs: string[];
  weak_phrases: string[];
  findings: ScanFinding[];
  score: number;
}

export interface SectionsResult {
  present: Record<string, boolean>;
  missing: string[];
  count: number;
  score: number;
}

export interface JdMatchResult {
  provided: boolean;
  score: number | null;
  matched: string[];
  missing: string[];
  coverage: number | null;
}

export interface ScanRequest {
  jd_text: string;
}

export interface ScanResponse {
  id: string;
  resume_id: string;
  engine_version: string;
  created_at: string;
  estimated_score: number;
  score_label: string;
  readability: ReadabilityResult;
  sections: SectionsResult;
  jd_match: JdMatchResult;
}

export interface ExportResponse {
  export_id: string;
  resume_id: string;
  status: string;
  download_url: string | null;
  allowance_remaining: number;
  charged: boolean;
}

export type GroundingStatus = "grounded" | "partially_grounded" | "rejected";
export type SuggestionFeedbackStatus = "applied" | "dismissed";
export type SuggestionKind =
  | "rewrite_bullet"
  | "add_metric"
  | "strengthen_verb"
  | "add_section"
  | "keyword_gap"
  | "tighten_wording";

export interface GroundingIssue {
  kind: SuggestionKind;
  code: string;
  message: string;
  ungrounded_terms: string[];
}

export interface GroundedSuggestion {
  key: string;
  kind: SuggestionKind;
  section: string;
  original: string;
  proposed: string;
  rationale: string;
  evidence: string[];
  status: GroundingStatus;
  issues: GroundingIssue[];
}

export interface SuggestionsResponse {
  id: string;
  resume_id: string;
  scan_id: string | null;
  source: "ai" | "rules";
  model: string | null;
  prompt_version: string | null;
  engine_version: string;
  grounding_status: GroundingStatus;
  grounding_summary: Record<string, unknown>;
  suggestions: GroundedSuggestion[];
  fallback: boolean;
  notice: string | null;
  created_at: string;
}

export interface SuggestionFeedbackRequest {
  suggestion_key: string;
  status: SuggestionFeedbackStatus;
}

export interface SuggestionFeedbackResponse {
  suggestion_key: string;
  status: SuggestionFeedbackStatus;
  accepted_so_far: number;
  dismissed_so_far: number;
}

export interface SuggestionMetrics {
  batches: number;
  grounded: number;
  partially_grounded: number;
  rejected: number;
  applied: number;
  dismissed: number;
  acceptance_rate: number | null;
  by_kind: Record<string, number>;
}

export interface OrderResponse {
  order_id: string;
  razorpay_order_id: string | null;
  key_id: string | null;
  amount_paise: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded" | string;
  stub: boolean;
}

export interface PaymentVerifyRequest {
  order_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface PaymentVerifyResponse {
  order_id: string;
  status: string;
  verified: boolean;
}
