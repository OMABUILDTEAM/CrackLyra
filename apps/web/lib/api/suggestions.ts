import { apiRequest } from "@/lib/api/client";
import type {
  SuggestionFeedbackRequest,
  SuggestionFeedbackResponse,
  SuggestionsResponse,
} from "@/lib/api/types";

export function generateSuggestions(
  token: string,
  resumeId: string
): Promise<SuggestionsResponse> {
  return apiRequest<SuggestionsResponse>(
    `/api/v1/resumes/${encodeURIComponent(resumeId)}/suggestions`,
    {
      method: "POST",
      token,
      timeoutMs: 45_000,
    }
  );
}

export function getLatestSuggestions(
  token: string,
  resumeId: string
): Promise<SuggestionsResponse> {
  return apiRequest<SuggestionsResponse>(
    `/api/v1/resumes/${encodeURIComponent(resumeId)}/suggestions`,
    { token }
  );
}

export function sendSuggestionFeedback(
  token: string,
  resumeId: string,
  suggestionId: string,
  payload: SuggestionFeedbackRequest
): Promise<SuggestionFeedbackResponse> {
  return apiRequest<SuggestionFeedbackResponse>(
    `/api/v1/resumes/${encodeURIComponent(resumeId)}/suggestions/${encodeURIComponent(suggestionId)}/feedback`,
    {
      method: "POST",
      token,
      body: payload,
    }
  );
}
