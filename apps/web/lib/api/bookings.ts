import { apiRequest } from "@/lib/api/client";
import type {
  BookingCreateRequest,
  BookingListResponse,
  BookingResponse,
} from "@/lib/api/types";

export function createBooking(
  token: string,
  payload: BookingCreateRequest,
  idempotencyKey?: string
): Promise<BookingResponse> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return apiRequest<BookingResponse>("/api/v1/bookings", {
    method: "POST",
    token,
    body: payload,
    headers,
  });
}

export function listMyBookings(token: string): Promise<BookingListResponse> {
  return apiRequest<BookingListResponse>("/api/v1/bookings", { token });
}

export function listInterviewerBookings(
  token: string
): Promise<BookingListResponse> {
  return apiRequest<BookingListResponse>("/api/v1/bookings/interviewer", { token });
}

export function getBooking(
  token: string,
  bookingId: string
): Promise<BookingResponse> {
  return apiRequest<BookingResponse>(
    `/api/v1/bookings/${encodeURIComponent(bookingId)}`,
    { token }
  );
}

export function cancelBooking(
  token: string,
  bookingId: string
): Promise<BookingResponse> {
  return apiRequest<BookingResponse>(
    `/api/v1/bookings/${encodeURIComponent(bookingId)}/cancel`,
    { method: "POST", token }
  );
}
