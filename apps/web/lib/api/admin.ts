import { apiRequest } from "@/lib/api/client";
import type { AdminWhoamiResponse, SuggestionMetrics } from "@/lib/api/types";

export function getAdminWhoami(token: string): Promise<AdminWhoamiResponse> {
  return apiRequest<AdminWhoamiResponse>("/api/v1/admin/whoami", { token });
}

export function getSuggestionMetrics(token: string): Promise<SuggestionMetrics> {
  return apiRequest<SuggestionMetrics>("/api/v1/admin/metrics/suggestions", { token });
}
