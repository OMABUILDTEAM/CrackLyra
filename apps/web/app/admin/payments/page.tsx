"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  dispatchOutbox,
  expireHolds,
  getReconciliation,
  type ReconciliationResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { CheckIcon } from "@/components/ui/Icons";

export default function AdminPaymentsPage() {
  const { token } = useAuth();
  const [recon, setRecon] = useState<ReconciliationResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setRecon(await getReconciliation(token));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getReconciliation(token)
      .then((res) => {
        if (!cancelled) {
          setRecon(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleExpireHolds = async () => {
    if (!token) return;
    setBusy("holds");
    setError(null);
    setNotice(null);
    try {
      const res = await expireHolds(token);
      setNotice(`Released ${res.released} expired hold(s).`);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleDispatchOutbox = async () => {
    if (!token) return;
    setBusy("outbox");
    setError(null);
    setNotice(null);
    try {
      const res = await dispatchOutbox(token);
      setNotice(`Dispatched ${res.sent} pending outbox event(s).`);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin · Payments"
        title="Reconciliation & Maintenance"
        description="Verify every paid order owns exactly one entitlement and run hold reaping or outbox dispatch maintenance jobs."
        actions={
          <>
            <button
              type="button"
              disabled={!token || busy === "holds"}
              onClick={() => void handleExpireHolds()}
              className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
            >
              {busy === "holds" ? "Releasing..." : "Expire stale holds"}
            </button>
            <button
              type="button"
              disabled={!token || busy === "outbox"}
              onClick={() => void handleDispatchOutbox()}
              className="h-9.5 rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
            >
              {busy === "outbox" ? "Dispatching..." : "Dispatch outbox"}
            </button>
          </>
        }
      />

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Sign in with an admin token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to run reconciliation checks.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void load()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <LoadingPanel label="Checking payment ledger" />
      ) : recon ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Overall health"
            value={recon.ok ? "OK" : "CHECK"}
            tone={recon.ok ? "accent" : "danger"}
          />
          <StatCard label="Paid orders" value={recon.paid_orders} />
          <StatCard
            label="Paid w/o credit"
            value={recon.paid_orders_without_entitlement}
            tone={recon.paid_orders_without_entitlement > 0 ? "danger" : "default"}
          />
          <StatCard
            label="Bookings w/o credit"
            value={recon.confirmed_bookings_without_entitlement}
            tone={recon.confirmed_bookings_without_entitlement > 0 ? "danger" : "default"}
          />
          <StatCard
            label="Expired holds open"
            value={recon.expired_holds_still_open}
            tone={recon.expired_holds_still_open > 0 ? "warn" : "default"}
          />
        </div>
      ) : null}
    </div>
  );
}
