import { apiRequest } from "@/lib/api/client";
import type { HealthResponse, MeResponse, ReadyResponse } from "@/lib/api/types";

export function getHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/healthz");
}

export function getReady(): Promise<ReadyResponse> {
  return apiRequest<ReadyResponse>("/readyz");
}

export function getMe(token: string): Promise<MeResponse> {
  return apiRequest<MeResponse>("/api/v1/me", { token });
}
