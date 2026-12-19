import type { ErrorEnvelope } from "@/lib/api/types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly details: Record<string, unknown>;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    requestId?: string | null;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.requestId = params.requestId ?? null;
    this.details = params.details ?? {};
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export async function parseApiError(response: Response): Promise<ApiError> {
  const headerRequestId = response.headers.get("X-Request-ID");
  let payload: unknown = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    (payload as ErrorEnvelope).error &&
    typeof (payload as ErrorEnvelope).error.message === "string"
  ) {
    const body = (payload as ErrorEnvelope).error;
    return new ApiError({
      status: response.status,
      code: body.code || "http_error",
      message: body.message,
      requestId: body.request_id || headerRequestId,
      details: body.details || {},
    });
  }

  return new ApiError({
    status: response.status,
    code: response.status === 0 ? "network_error" : "http_error",
    message: response.statusText || "Request failed. Please try again.",
    requestId: headerRequestId,
  });
}

export function formatErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}
