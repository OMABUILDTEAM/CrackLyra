import { apiRequest } from "@/lib/api/client";
import type {
  OrderResponse,
  PaymentVerifyRequest,
  PaymentVerifyResponse,
  SimulateCaptureResponse,
} from "@/lib/api/types";

export function createOrder(
  token: string,
  idempotencyKey?: string
): Promise<OrderResponse> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return apiRequest<OrderResponse>("/api/v1/payments/orders", {
    method: "POST",
    token,
    headers,
  });
}

export function getOrder(token: string, orderId: string): Promise<OrderResponse> {
  return apiRequest<OrderResponse>(
    `/api/v1/payments/orders/${encodeURIComponent(orderId)}`,
    { token }
  );
}

export function verifyPayment(
  token: string,
  payload: PaymentVerifyRequest
): Promise<PaymentVerifyResponse> {
  return apiRequest<PaymentVerifyResponse>("/api/v1/payments/verify", {
    method: "POST",
    token,
    body: payload,
  });
}

export function simulateCapture(
  token: string,
  orderId: string
): Promise<SimulateCaptureResponse> {
  return apiRequest<SimulateCaptureResponse>(
    `/api/v1/payments/orders/${encodeURIComponent(orderId)}/simulate-capture`,
    { method: "POST", token }
  );
}
