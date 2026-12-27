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

export interface SimulateCaptureResponse {
  order_id: string;
  order_status: string;
  booking_status: string | null;
}

// --- Scheduling & Entitlements (Phase 3) ------------------------------------

export type Funding = "entitlement" | "payment" | "seat";

export interface SlotCreateRequest {
  start_at: string;
  end_at: string;
  timezone?: string;
}

export interface SlotUpdateRequest {
  start_at?: string;
  end_at?: string;
}

export interface SlotResponse {
  id: string;
  interviewer_id: string;
  interviewer_name: string | null;
  status: "open" | "held" | "booked" | "cancelled" | string;
  start_at_utc: string;
  end_at_utc: string;
  start_at_ist: string;
  end_at_ist: string;
  duration_minutes: number;
  hold_expires_at: string | null;
}

export interface SlotListResponse {
  items: SlotResponse[];
  count: number;
}

export interface BookingCreateRequest {
  slot_id: string;
  funding: Funding;
  seat_id?: string | null;
}

export interface BookingResponse {
  id: string;
  slot_id: string;
  student_id: string;
  interviewer_id: string;
  status: string;
  funding: Funding | string;
  entitlement_id: string | null;
  seat_id: string | null;
  order_id: string | null;
  start_at_utc: string;
  end_at_utc: string;
  start_at_ist: string;
  end_at_ist: string;
  hold_expires_at: string | null;
  cancel_reason: string | null;
  created_at: string;
  payment: OrderResponse | null;
}

export interface BookingListResponse {
  items: BookingResponse[];
  count: number;
}

export interface EntitlementItem {
  id: string;
  source: string;
  status: string;
  consumed_booking_id: string | null;
  created_at: string;
}

export interface EntitlementSummary {
  available: number;
  items: EntitlementItem[];
}

export interface ReconciliationResponse {
  paid_orders_without_entitlement: number;
  confirmed_bookings_without_entitlement: number;
  expired_holds_still_open: number;
  paid_orders: number;
  ok: boolean;
}
export type IssueStatusFilter = "open" | "reviewed" | "restored" | "dismissed";

export interface ExpireHoldsResponse {
  released: number;
}

export interface CollegeCreateRequest {
  name: string;
  domain?: string | null;
}

export interface CollegeResponse {
  id: string;
  name: string;
  domain: string | null;
  created_at: string;
}

export interface CollegeListResponse {
  items: CollegeResponse[];
  count: number;
}

export interface CohortCreateRequest {
  college_id: string;
  name: string;
}

export interface CollegeCohortCreateRequest {
  name: string;
}

export interface CohortResponse {
  id: string;
  college_id: string;
  college_name: string;
  name: string;
  created_at: string;
}

export interface CohortListResponse {
  items: CohortResponse[];
  count: number;
}

export interface InviteBatchCreateRequest {
  count: number;
}

export interface InviteCodeItem {
  seat_id: string;
  cohort_id: string;
  status: string;
  invite_code: string;
}

export interface InviteBatchResponse {
  items: InviteCodeItem[];
  count: number;
  note?: string;
}

export interface SeatResponse {
  id: string;
  cohort_id: string;
  status: string;
  claimed_by_student_id: string | null;
  claimed_at: string | null;
  used_at: string | null;
  created_at: string;
}

export interface SeatListResponse {
  items: SeatResponse[];
  count: number;
}

export interface InviteRedeemRequest {
  code: string;
}

export interface CohortProgressResponse {
  total_seats: number;
  available: number;
  claimed: number;
  used: number;
  revoked: number;
  students: number;
  bookings_confirmed: number;
  bookings_completed: number;
}

export interface ConsentCreateRequest {
  kind?: "no_recording";
  version?: string;
}

export interface ConsentResponse {
  id: string;
  booking_id: string;
  user_id: string;
  kind: string;
  version: string;
  accepted_at: string;
}

export interface InterviewRoomResponse {
  provider: string;
  room_name: string;
  room_url: string;
  expires_at_utc: string;
  expires_at_ist: string;
  recording_enabled: boolean;
}

export interface InterviewOverviewResponse {
  booking_id: string;
  status: string;
  student_id: string;
  interviewer_id: string;
  start_at_utc: string;
  end_at_utc: string;
  start_at_ist: string;
  end_at_ist: string;
  consent_accepted: boolean;
  consent_version: string;
  room: InterviewRoomResponse | null;
}

export interface JoinResponse {
  booking_id: string;
  room_name: string;
  room_url: string;
  token: string;
  provider: string;
  is_owner: boolean;
  recording_enabled: boolean;
  expires_at_utc: string;
  expires_at_ist: string;
}

export interface TechnicalEventCreateRequest {
  type: string;
  occurred_at?: string;
  metadata?: Record<string, unknown>;
}

export interface TechnicalEventResponse {
  id: string;
  booking_id: string;
  user_id: string | null;
  type: string;
  occurred_at_utc: string;
  occurred_at_ist: string;
  metadata: Record<string, unknown>;
  context_note: string | null;
  resolution_status: string;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface ContextCreateRequest {
  event_id?: string | null;
  context_note: string;
}

export interface IssueResponse extends TechnicalEventResponse {
  student_id: string;
  student_name: string | null;
}

export interface IssueListResponse {
  items: IssueResponse[];
  count: number;
}

export interface IssueResolveRequest {
  resolution_status: "reviewed" | "restored" | "dismissed";
}

export interface DispatchOutboxResponse {
  sent: number;
}

