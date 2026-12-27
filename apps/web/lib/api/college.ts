import { apiRequest } from "@/lib/api/client";
import type {
  CohortListResponse,
  CohortProgressResponse,
  CohortResponse,
  CollegeCohortCreateRequest,
  InviteBatchCreateRequest,
  InviteBatchResponse,
  InviteRedeemRequest,
  SeatListResponse,
  SeatResponse,
} from "@/lib/api/types";

export function listMyCollegeCohorts(token: string): Promise<CohortListResponse> {
  return apiRequest<CohortListResponse>("/api/v1/college/cohorts", { token });
}

export function createMyCollegeCohort(
  token: string,
  payload: CollegeCohortCreateRequest
): Promise<CohortResponse> {
  return apiRequest<CohortResponse>("/api/v1/college/cohorts", {
    method: "POST",
    token,
    body: payload,
  });
}

export function createCollegeInvites(
  token: string,
  cohortId: string,
  payload: InviteBatchCreateRequest
): Promise<InviteBatchResponse> {
  return apiRequest<InviteBatchResponse>(
    `/api/v1/college/cohorts/${encodeURIComponent(cohortId)}/invites`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}

export function listCollegeCohortSeats(
  token: string,
  cohortId: string
): Promise<SeatListResponse> {
  return apiRequest<SeatListResponse>(
    `/api/v1/college/cohorts/${encodeURIComponent(cohortId)}/seats`,
    { token }
  );
}

export function getCohortProgress(
  token: string,
  cohortId: string
): Promise<CohortProgressResponse> {
  return apiRequest<CohortProgressResponse>(
    `/api/v1/college/cohorts/${encodeURIComponent(cohortId)}/progress`,
    { token }
  );
}

export function redeemInvite(
  token: string,
  payload: InviteRedeemRequest
): Promise<SeatResponse> {
  return apiRequest<SeatResponse>("/api/v1/invites/redeem", {
    method: "POST",
    token,
    body: payload,
  });
}