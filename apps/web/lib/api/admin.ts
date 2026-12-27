import { apiRequest } from "@/lib/api/client";
import type {
  AdminWhoamiResponse,
  CohortCreateRequest,
  CohortListResponse,
  CohortResponse,
  CollegeCreateRequest,
  CollegeListResponse,
  CollegeResponse,
  DispatchOutboxResponse,
  ExpireHoldsResponse,
  InviteBatchCreateRequest,
  InviteBatchResponse,
  IssueListResponse,
  IssueResolveRequest,
  ReconciliationResponse,
  SeatListResponse,
  SeatResponse,
  SuggestionMetrics,
  TechnicalEventResponse,
} from "@/lib/api/types";

export function getAdminWhoami(token: string): Promise<AdminWhoamiResponse> {
  return apiRequest<AdminWhoamiResponse>("/api/v1/admin/whoami", { token });
}

export function getSuggestionMetrics(token: string): Promise<SuggestionMetrics> {
  return apiRequest<SuggestionMetrics>("/api/v1/admin/metrics/suggestions", { token });
}

export function getReconciliation(token: string): Promise<ReconciliationResponse> {
  return apiRequest<ReconciliationResponse>("/api/v1/admin/reconciliation", { token });
}

export function expireHolds(token: string): Promise<ExpireHoldsResponse> {
  return apiRequest<ExpireHoldsResponse>("/api/v1/admin/maintenance/expire-holds", {
    method: "POST",
    token,
  });
}

export function dispatchOutbox(token: string): Promise<DispatchOutboxResponse> {
  return apiRequest<DispatchOutboxResponse>(
    "/api/v1/admin/maintenance/dispatch-outbox",
    {
      method: "POST",
      token,
    }
  );
}

export function listColleges(token: string): Promise<CollegeListResponse> {
  return apiRequest<CollegeListResponse>("/api/v1/admin/colleges", { token });
}

export function createCollege(
  token: string,
  payload: CollegeCreateRequest
): Promise<CollegeResponse> {
  return apiRequest<CollegeResponse>("/api/v1/admin/colleges", {
    method: "POST",
    token,
    body: payload,
  });
}

export function listCohorts(
  token: string,
  collegeId?: string
): Promise<CohortListResponse> {
  const query = collegeId ? `?college_id=${encodeURIComponent(collegeId)}` : "";
  return apiRequest<CohortListResponse>(`/api/v1/admin/cohorts${query}`, { token });
}

export function createCohort(
  token: string,
  payload: CohortCreateRequest
): Promise<CohortResponse> {
  return apiRequest<CohortResponse>("/api/v1/admin/cohorts", {
    method: "POST",
    token,
    body: payload,
  });
}

export function createInvites(
  token: string,
  cohortId: string,
  payload: InviteBatchCreateRequest
): Promise<InviteBatchResponse> {
  return apiRequest<InviteBatchResponse>(
    `/api/v1/admin/cohorts/${encodeURIComponent(cohortId)}/invites`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}

export function listCohortSeats(
  token: string,
  cohortId: string
): Promise<SeatListResponse> {
  return apiRequest<SeatListResponse>(
    `/api/v1/admin/cohorts/${encodeURIComponent(cohortId)}/seats`,
    { token }
  );
}

export function revokeSeat(token: string, seatId: string): Promise<SeatResponse> {
  return apiRequest<SeatResponse>(
    `/api/v1/admin/seats/${encodeURIComponent(seatId)}/revoke`,
    {
      method: "POST",
      token,
    }
  );
}

export function listIssues(
  token: string,
  params: { status?: string; limit?: number } = {}
): Promise<IssueListResponse> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiRequest<IssueListResponse>(`/api/v1/admin/issues${suffix}`, { token });
}

export const createAdminCollege = createCollege;

export function resolveIssue(
  token: string,
  issueId: string,
  payload: IssueResolveRequest
): Promise<TechnicalEventResponse> {
  return apiRequest<TechnicalEventResponse>(
    `/api/v1/admin/issues/${encodeURIComponent(issueId)}/resolve`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}
export const createAdminCohort = createCohort;
export const createAdminInvites = createInvites;
export const listAdminColleges = listColleges;
export const listAdminCohorts = listCohorts;
export const listAdminCohortSeats = listCohortSeats;