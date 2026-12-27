"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createOrder,
  getOrder,
  listEntitlements,
  simulateCapture,
  verifyPayment,
  type EntitlementSummary,
  type OrderResponse,
  type PaymentVerifyResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatInrFromPaise, humanizeSnake } from "@/lib/format";
import { ErrorAlert } from "@/components/portal/FeedbackStates";
import { CheckIcon } from "@/components/ui/Icons";

export default function StudentBillingPage() {
  const { token } = useAuth();
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [lookupId, setLookupId] = useState("");
  const [creating, setCreating] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<PaymentVerifyResponse | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [paymentId, setPaymentId] = useState("");
  const [signature, setSignature] = useState("");

  const loadEntitlements = useCallback(async () => {
    if (!token) return;
    try {
      setEntitlements(await listEntitlements(token));
    } catch {
      // Non-blocking summary
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listEntitlements(token)
      .then((res) => {
        if (!cancelled) setEntitlements(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSimulateCapture = async () => {
    if (!token || !order) return;
    setSimulating(true);
    setError(null);
    try {
      const res = await simulateCapture(token, order.order_id);
      setOrder((prev) => (prev ? { ...prev, status: res.order_status } : prev));
      await loadEntitlements();
    } catch (err) {
      setError(err);
    } finally {
      setSimulating(false);
    }
  };

  const handleCreateOrder = async () => {
    if (!token) return;
    setCreating(true);
    setError(null);
    setVerifyResult(null);
    try {
      const created = await createOrder(token);
      setOrder(created);
      setLookupId(created.order_id);
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !lookupId.trim()) return;
    setLookingUp(true);
    setError(null);
    setVerifyResult(null);
    try {
      const found = await getOrder(token, lookupId.trim());
      setOrder(found);
    } catch (err) {
      setError(err);
    } finally {
      setLookingUp(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !order || !order.razorpay_order_id) return;
    setVerifying(true);
    setError(null);
    try {
      const result = await verifyPayment(token, {
        order_id: order.order_id,
        razorpay_order_id: order.razorpay_order_id,
        razorpay_payment_id: paymentId.trim(),
        razorpay_signature: signature.trim(),
      });
      setVerifyResult(result);
      setOrder((prev) => (prev ? { ...prev, status: result.status } : prev));
    } catch (err) {
      setError(err);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
          Billing · Test Mode
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Orders & Payments
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px] text-ink-secondary">
          Connected to Razorpay test-mode endpoints. When Razorpay keys are not set on
          the backend, orders are returned with <code className="font-mono">stub: true</code>.
        </p>
      </div>

      {error ? <ErrorAlert error={error} /> : null}

      <div className="rounded-2xl border border-line bg-card p-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
          Available interview credits
        </p>
        <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
          {entitlements ? entitlements.available : "—"}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Create order */}
        <section className="rounded-2xl border border-line bg-card p-6">
          <h2 className="text-[17px] font-semibold text-ink">Start test-mode order</h2>
          <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-secondary">
            Creates an order on <code className="font-mono">POST /api/v1/payments/orders</code>.
            The amount in paise is determined strictly by the backend.
          </p>
          <button
            type="button"
            onClick={() => void handleCreateOrder()}
            disabled={creating}
            className="mt-5 h-10.5 rounded-lg bg-ink px-5 text-[14px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
          >
            {creating ? "Creating order..." : "Create order"}
          </button>
        </section>

        {/* Lookup order */}
        <form
          onSubmit={(e) => void handleLookup(e)}
          className="rounded-2xl border border-line bg-card p-6"
        >
          <h2 className="text-[17px] font-semibold text-ink">Look up order by ID</h2>
          <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-secondary">
            There is no orders list endpoint on <code className="font-mono">dev</code> yet.
            Enter an order UUID to read its current status.
          </p>
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Order UUID"
              required
              className="h-10.5 flex-1 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-accent focus:bg-white"
            />
            <button
              type="submit"
              disabled={lookingUp || !lookupId.trim()}
              className="h-10.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
            >
              {lookingUp ? "Loading..." : "Fetch"}
            </button>
          </div>
        </form>
      </div>

      {/* Active order summary */}
      {order ? (
        <section className="rounded-2xl border border-line bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <h2 className="text-[17px] font-semibold text-ink">Order details</h2>
            <div className="flex items-center gap-2">
              {order.stub ? (
                <span className="rounded-full border border-[#d9c19c] bg-[#fefaf1] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#92400e]">
                  Stub order
                </span>
              ) : null}
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[12px] font-medium text-accent">
                {humanizeSnake(order.status)}
              </span>
            </div>
          </div>

          <dl className="mt-5 grid gap-4 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Amount
              </dt>
              <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                {formatInrFromPaise(order.amount_paise)}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Order ID
              </dt>
              <dd className="mt-1 break-all font-mono text-[12px] text-ink">
                {order.order_id}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Razorpay Order ID
              </dt>
              <dd className="mt-1 break-all font-mono text-[12px] text-ink">
                {order.razorpay_order_id || "—"}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Currency
              </dt>
              <dd className="mt-1 font-mono text-[12px] text-ink">{order.currency}</dd>
            </div>
          </dl>

          {verifyResult ? (
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
              <CheckIcon className="h-4 w-4" />
              <span>
                Payment verified ({humanizeSnake(verifyResult.status)}).
              </span>
            </div>
          ) : null}

          {order.stub && order.status === "pending" ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <p className="text-[13px] text-ink-secondary">
                Local/test stub order — simulate capture to grant an interview credit.
              </p>
              <button
                type="button"
                disabled={simulating}
                onClick={() => void handleSimulateCapture()}
                className="h-9.5 rounded-lg bg-accent px-4 text-[13px] font-medium text-white hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
              >
                {simulating ? "Simulating..." : "Simulate capture"}
              </button>
            </div>
          ) : null}

          {!order.stub && order.razorpay_order_id && order.status !== "paid" ? (
            <form
              onSubmit={(e) => void handleVerify(e)}
              className="mt-6 space-y-3 border-t border-line pt-5"
            >
              <p className="text-[13px] font-semibold text-ink">
                Verify Razorpay checkout signature
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={paymentId}
                  onChange={(e) => setPaymentId(e.target.value)}
                  placeholder="razorpay_payment_id"
                  className="h-10 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-accent focus:bg-white"
                />
                <input
                  type="text"
                  required
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  placeholder="razorpay_signature"
                  className="h-10 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-accent focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={verifying}
                className="h-9.5 rounded-lg bg-accent px-4 text-[13px] font-medium text-white hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
              >
                {verifying ? "Verifying..." : "Verify signature"}
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
