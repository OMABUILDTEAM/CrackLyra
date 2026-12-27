import { apiRequest } from "@/lib/api/client";
import type { EntitlementSummary } from "@/lib/api/types";

export function listEntitlements(token: string): Promise<EntitlementSummary> {
  return apiRequest<EntitlementSummary>("/api/v1/entitlements", { token });
}
