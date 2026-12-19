import { env } from "@/lib/env";
import { ApiError, parseApiError } from "@/lib/api/errors";

export interface RequestOptions extends Omit<RequestInit, "body"> {
  token?: string | null;
  body?: unknown;
  timeoutMs?: number;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${env.apiUrl}${normalized}`;
}

function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `web_${crypto.randomUUID().replaceAll("-", "")}`;
  }
  return `web_${Date.now()}`;
}

async function doFetch(path: string, options: RequestOptions = {}): Promise<Response> {
  const { token, body, timeoutMs = 25_000, headers: customHeaders, ...rest } = options;

  const headers = new Headers(customHeaders);
  if (!headers.has("X-Request-ID")) {
    headers.set("X-Request-ID", createRequestId());
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let encodedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    encodedBody = body;
  } else if (body !== undefined) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    encodedBody = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildUrl(path), {
      ...rest,
      headers,
      body: encodedBody,
      signal: rest.signal ?? controller.signal,
    });

    if (!response.ok) {
      throw await parseApiError(response);
    }
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError({
        status: 408,
        code: "timeout",
        message: "The server took too long to respond. Please retry.",
      });
    }
    throw new ApiError({
      status: 0,
      code: "network_error",
      message: `Cannot reach the API at ${env.apiUrl}. Ensure the backend is running and CORS allows this origin.`,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const response = await doFetch(path, options);
  return (await response.json()) as T;
}

export async function apiRequestBlob(
  path: string,
  options: RequestOptions = {}
): Promise<{ blob: Blob; filename: string | null }> {
  const response = await doFetch(path, options);
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="([^"]+)"/i);
  return { blob, filename: match?.[1] ?? null };
}
