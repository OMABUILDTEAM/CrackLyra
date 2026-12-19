"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAdminWhoami,
  getSuggestionMetrics,
  type AdminWhoamiResponse,
  type SuggestionMetrics,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { humanizeSnake } from "@/lib/format";
import { ApiStatusPill } from "@/components/portal/ApiStatusPill";
import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { ShieldCheckIcon } from "@/components/ui/Icons";

export default function AdminDashboardPage() {
  const { token } = useAuth();
  const [whoami, setWhoami] = useState<AdminWhoamiResponse | null>(null);
  const [metrics, setMetrics] = useState<SuggestionMetrics | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [identity, suggestionStats] = await Promise.all([
        getAdminWhoami(token),
        getSuggestionMetrics(token),
      ]);
      setWhoami(identity);
      setMetrics(suggestionStats);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([getAdminWhoami(token), getSuggestionMetrics(token)])
      .then(([identity, suggestionStats]) => {
        if (cancelled) return;
        setWhoami(identity);
        setMetrics(suggestionStats);
        setError(null);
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

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            Admin Operations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Suggestion Quality & Access
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Live metrics from <code className="font-mono">/api/v1/admin/metrics/suggestions</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft cursor-pointer"
        >
          Refresh
        </button>
      </div>

      <ApiStatusPill />

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Auth guard is paused for local testing. Sign in with an admin token on{" "}
          <a href="/login" className="font-medium underline">
            /login
          </a>{" "}
          to load live <code className="font-mono">/api/v1/admin/metrics/suggestions</code>{" "}
          data.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <LoadingPanel label="Loading admin metrics" />
      ) : (
        <>
          {whoami ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] text-accent">
              <ShieldCheckIcon className="h-4 w-4 shrink-0" />
              <span>
                Admin guard verified via <code className="font-mono">/admin/whoami</code> —
                role <strong className="font-semibold">{whoami.role}</strong> ({whoami.id})
              </span>
            </div>
          ) : null}

          {metrics ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Suggestion batches
                  </p>
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                    {metrics.batches}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Acceptance rate
                  </p>
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                    {metrics.acceptance_rate !== null
                      ? `${Math.round(metrics.acceptance_rate * 100)}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Applied verdicts
                  </p>
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-accent">
                    {metrics.applied}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    Dismissed verdicts
                  </p>
                  <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                    {metrics.dismissed}
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-line bg-card p-6">
                  <h2 className="text-[16px] font-semibold text-ink">
                    Grounding verification breakdown
                  </h2>
                  <dl className="mt-4 divide-y divide-line text-[14px]">
                    <div className="flex justify-between py-3">
                      <dt className="text-ink-secondary">Grounded</dt>
                      <dd className="font-mono font-semibold text-[#047857]">
                        {metrics.grounded}
                      </dd>
                    </div>
                    <div className="flex justify-between py-3">
                      <dt className="text-ink-secondary">Partially grounded</dt>
                      <dd className="font-mono font-semibold text-[#b45309]">
                        {metrics.partially_grounded}
                      </dd>
                    </div>
                    <div className="flex justify-between py-3">
                      <dt className="text-ink-secondary">Rejected</dt>
                      <dd className="font-mono font-semibold text-[#b42318]">
                        {metrics.rejected}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="rounded-2xl border border-line bg-card p-6">
                  <h2 className="text-[16px] font-semibold text-ink">
                    Suggestions by kind
                  </h2>
                  {Object.keys(metrics.by_kind).length === 0 ? (
                    <p className="mt-4 text-[14px] text-ink-muted">
                      No suggestions generated yet.
                    </p>
                  ) : (
                    <dl className="mt-4 divide-y divide-line text-[14px]">
                      {Object.entries(metrics.by_kind).map(([kind, count]) => (
                        <div key={kind} className="flex justify-between py-3">
                          <dt className="text-ink-secondary">{humanizeSnake(kind)}</dt>
                          <dd className="font-mono font-semibold text-ink">{count}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </section>
              </div>
            </>
          ) : null}

          <section className="rounded-2xl border border-line bg-card p-6">
            <h2 className="text-[15px] font-semibold text-ink">
              Pending admin modules
            </h2>
            <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-secondary">
              Reconciliation & expired-hold maintenance live on the unmerged{" "}
              <code className="font-mono text-[12px]">phase-3</code> branch. Role
              management, interrupted-session review, and college cohort allocation APIs
              are not built yet.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
