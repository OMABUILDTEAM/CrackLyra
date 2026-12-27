import { apiRequest } from "@/lib/api/client";
import type {
  SlotCreateRequest,
  SlotListResponse,
  SlotResponse,
  SlotUpdateRequest,
} from "@/lib/api/types";

export interface ListSlotsParams {
  interviewerId?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export function listSlots(
  token: string,
  params: ListSlotsParams = {}
): Promise<SlotListResponse> {
  const query = new URLSearchParams();
  if (params.interviewerId) query.set("interviewer_id", params.interviewerId);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiRequest<SlotListResponse>(`/api/v1/slots${suffix}`, { token });
}

export function listMySlots(token: string): Promise<SlotListResponse> {
  return apiRequest<SlotListResponse>("/api/v1/slots/mine", { token });
}

export function getSlot(token: string, slotId: string): Promise<SlotResponse> {
  return apiRequest<SlotResponse>(`/api/v1/slots/${encodeURIComponent(slotId)}`, {
    token,
  });
}

export function createSlot(
  token: string,
  payload: SlotCreateRequest
): Promise<SlotResponse> {
  return apiRequest<SlotResponse>("/api/v1/slots", {
    method: "POST",
    token,
    body: payload,
  });
}

export function updateSlot(
  token: string,
  slotId: string,
  payload: SlotUpdateRequest
): Promise<SlotResponse> {
  return apiRequest<SlotResponse>(`/api/v1/slots/${encodeURIComponent(slotId)}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export function cancelSlot(token: string, slotId: string): Promise<SlotResponse> {
  return apiRequest<SlotResponse>(`/api/v1/slots/${encodeURIComponent(slotId)}`, {
    method: "DELETE",
    token,
  });
}
