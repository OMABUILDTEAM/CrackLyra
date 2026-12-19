import { apiRequest } from "@/lib/api/client";
import type {
  OrderResponse,
  PaymentVerifyRequest,
  PaymentVerifyResponse,
} from "@/lib/api/types";

export function createOrder(token: string): Promise<OrderResponse> {
  return apiRequest<OrderResponse>("/api/v1/payments/orders", {
    method: "POST",
    token,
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
