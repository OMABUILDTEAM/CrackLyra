import { apiRequest } from "@/lib/api/client";
import type {
  ConsentCreateRequest,
  ConsentResponse,
  ContextCreateRequest,
  InterviewOverviewResponse,
  JoinResponse,
  TechnicalEventCreateRequest,
  TechnicalEventResponse,
} from "@/lib/api/types";

export function getInterview(
  token: string,
  bookingId: string
): Promise<InterviewOverviewResponse> {
  return apiRequest<InterviewOverviewResponse>(
    `/api/v1/interviews/${encodeURIComponent(bookingId)}`,
    { token }
  );
}

export function recordConsent(
  token: string,
  bookingId: string,
  payload: ConsentCreateRequest = {}
): Promise<ConsentResponse> {
  return apiRequest<ConsentResponse>(
    `/api/v1/interviews/${encodeURIComponent(bookingId)}/consent`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}

export function joinRoom(
  token: string,
  bookingId: string
): Promise<JoinResponse> {
  return apiRequest<JoinResponse>(
    `/api/v1/interviews/${encodeURIComponent(bookingId)}/join`,
    {
      method: "POST",
      token,
    }
  );
}

export function recordTechnicalEvent(
  token: string,
  bookingId: string,
  payload: TechnicalEventCreateRequest
): Promise<TechnicalEventResponse> {
  return apiRequest<TechnicalEventResponse>(
    `/api/v1/interviews/${encodeURIComponent(bookingId)}/events`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}

export const joinInterviewRoom = joinRoom;
export function submitContext(
  token: string,
  bookingId: string,
  payload: ContextCreateRequest
): Promise<TechnicalEventResponse> {
  return apiRequest<TechnicalEventResponse>(
    `/api/v1/interviews/${encodeURIComponent(bookingId)}/context`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}

export const submitInterviewContext = submitContext;

