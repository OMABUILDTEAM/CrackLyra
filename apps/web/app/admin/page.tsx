"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createAdminCohort,
  createAdminCollege,
  createAdminInvites,
  dispatchOutbox,
  expireHolds,
  getAdminWhoami,
  getReconciliation,
  getSuggestionMetrics,
  listAdminCohorts,
  listAdminCohortSeats,
  listAdminColleges,
  listIssues,
  resolveIssue,
  revokeSeat,
  type AdminWhoamiResponse,
  type CohortResponse,
  type CollegeResponse,
  type InviteCodeItem,
  type IssueResponse,
  type IssueStatusFilter,
  type ReconciliationResponse,
  type SeatResponse,
  type SuggestionMetrics,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { ApiStatusPill } from "@/components/portal/ApiStatusPill";
import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { CheckIcon, ShieldCheckIcon } from "@/components/ui/Icons";

export default function AdminDashboardPage() {
  const { token } = useAuth();
  const [whoami, setWhoami] = useState<AdminWhoamiResponse | null>(null);
  const [metrics, setMetrics] = useState<SuggestionMetrics | null>(null);
  const [reconciliation, setReconciliation] = useState<ReconciliationResponse | null>(null);
  const [colleges, setColleges] = useState<CollegeResponse[]>([]);
  const [cohorts, setCohorts] = useState<CohortResponse[]>([]);
  const [selectedCohortId, setSelectedCohortId] = useState("");
  const [seats, setSeats] = useState<SeatResponse[]>([]);
  const [generatedCodes, setGeneratedCodes] = useState<InviteCodeItem[]>([]);
  const [issues, setIssues] = useState<IssueResponse[]>([]);
  const [issueFilter, setIssueFilter] = useState<IssueStatusFilter | "">("");

  const [collegeName, setCollegeName] = useState("");
  const [collegeDomain, setCollegeDomain] = useState("");
  const [cohortCollegeId, setCohortCollegeId] = useState("");
  const [cohortName, setCohortName] = useState("");
  const [inviteCount, setInviteCount] = useState(5);

  const [loading, setLoading] = useState(Boolean(token));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [identity, sug, recon, colList, cohList, issueList] = await Promise.all([
        getAdminWhoami(token),
        getSuggestionMetrics(token),
        getReconciliation(token),
        listAdminColleges(token),
        listAdminCohorts(token),
        listIssues(token, issueFilter ? { status: issueFilter } : {}),
      ]);
      setWhoami(identity);
      setMetrics(sug);
      setReconciliation(recon);
      setColleges(colList.items);
      setCohorts(cohList.items);
      setIssues(issueList.items);
      if (colList.items.length > 0) {
        setCohortCollegeId((prev) => prev || colList.items[0].id);
      }
      if (cohList.items.length > 0) {
        setSelectedCohortId((prev) => prev || cohList.items[0].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [issueFilter, token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([
      getAdminWhoami(token),
      getSuggestionMetrics(token),
      getReconciliation(token),
      listAdminColleges(token),
      listAdminCohorts(token),
      listIssues(token, issueFilter ? { status: issueFilter } : {}),
    ])
      .then(([identity, sug, recon, colList, cohList, issueList]) => {
        if (cancelled) return;
        setWhoami(identity);
        setMetrics(sug);
        setReconciliation(recon);
        setColleges(colList.items);
        setCohorts(cohList.items);
        setIssues(issueList.items);
        if (colList.items.length > 0) {
          setCohortCollegeId((prev) => prev || colList.items[0].id);
        }
        if (cohList.items.length > 0) {
          setSelectedCohortId((prev) => prev || cohList.items[0].id);
        }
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
  }, [issueFilter, token]);

  useEffect(() => {
    if (!token || !selectedCohortId) return;
    let cancelled = false;
    listAdminCohortSeats(token, selectedCohortId)
      .then((res) => {
        if (!cancelled) setSeats(res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedCohortId, token]);

  const handleExpireHolds = async () => {
    if (!token) return;
    setBusy("holds");
    setError(null);
    setNotice(null);
    try {
      const res = await expireHolds(token);
      setNotice(`Released ${res.released} expired hold(s).`);
      setReconciliation(await getReconciliation(token));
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

  const handleCreateCollege = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !collegeName.trim()) return;
    setBusy("college");
    setError(null);
    setNotice(null);
    try {
      const created = await createAdminCollege(token, {
        name: collegeName.trim(),
        domain: collegeDomain.trim() || null,
      });
      setCollegeName("");
      setCollegeDomain("");
      setNotice(`College "${created.name}" created.`);
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleCreateCohort = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !cohortCollegeId || !cohortName.trim()) return;
    setBusy("cohort");
    setError(null);
    setNotice(null);
    try {
      const created = await createAdminCohort(token, {
        college_id: cohortCollegeId,
        name: cohortName.trim(),
      });
      setCohortName("");
      setSelectedCohortId(created.id);
      setNotice(`Cohort "${created.name}" created.`);
      await loadAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleCreateInvites = async () => {
    if (!token || !selectedCohortId) return;
    setBusy("invites");
    setError(null);
    setNotice(null);
    try {
      const res = await createAdminInvites(token, selectedCohortId, {
        count: inviteCount,
      });
      setGeneratedCodes(res.items);
      setNotice(`Generated ${res.count} invite code(s). Copy them now.`);
      setSeats((await listAdminCohortSeats(token, selectedCohortId)).items);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleRevokeSeat = async (seatId: string) => {
    if (!token) return;
    setBusy(seatId);
    setError(null);
    setNotice(null);
    try {
      await revokeSeat(token, seatId);
      setNotice(`Seat ${seatId.slice(0, 8)} revoked.`);
      if (selectedCohortId) {
        setSeats((await listAdminCohortSeats(token, selectedCohortId)).items);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleResolveIssue = async (
    issueId: string,
    resolution_status: "reviewed" | "restored" | "dismissed"
  ) => {
    if (!token) return;
    setBusy(issueId);
    setError(null);
    setNotice(null);
    try {
      await resolveIssue(token, issueId, { resolution_status });
      setNotice(`Issue marked ${resolution_status}.`);
      setIssues(
        (await listIssues(token, issueFilter ? { status: issueFilter } : {})).items
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            Admin Operations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Platform Operations & Quality
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Metrics, reconciliation, maintenance, colleges/cohorts, and interrupted
            sessions.
          </p>
        </div>

        <button
          type="button"
          disabled={!token || loading}
          onClick={() => void loadAll()}
          className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      <ApiStatusPill />

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Auth guard is paused for local testing. Sign in with an admin token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to load live admin data.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void loadAll()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <LoadingPanel label="Loading admin operations" />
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

          {/* Suggestion Metrics */}
          {metrics ? (
            <section className="space-y-4">
              <h2 className="text-[18px] font-semibold text-ink">
                AI Suggestion Metrics
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">
                    Batches
                  </p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-ink">
                    {metrics.batches}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">
                    Acceptance rate
                  </p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-ink">
                    {metrics.acceptance_rate !== null
                      ? `${Math.round(metrics.acceptance_rate * 100)}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">
                    Grounded / Partial / Rejected
                  </p>
                  <p className="mt-2 font-mono text-lg font-semibold text-ink">
                    {metrics.grounded} / {metrics.partially_grounded} / {metrics.rejected}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">
                    Applied / Dismissed
                  </p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-accent">
                    {metrics.applied} / {metrics.dismissed}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          {/* Reconciliation & Maintenance */}
          <section className="rounded-2xl border border-line bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-[17px] font-semibold text-ink">
                  Reconciliation & Maintenance
                </h2>
                <p className="mt-1 text-[13px] text-ink-secondary">
                  Checks payment-to-entitlement integrity and dispatches pending outbox
                  rows.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!token || busy === "holds"}
                  onClick={() => void handleExpireHolds()}
                  className="h-9.5 rounded-lg border border-line-strong bg-canvas px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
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
              </div>
            </div>

            {reconciliation ? (
              <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-line bg-canvas p-4">
                  <dt className="text-[11px] text-ink-muted">Status</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                    {reconciliation.ok ? "OK" : "CHECK"}
                  </dd>
                </div>
                <div className="rounded-xl border border-line bg-canvas p-4">
                  <dt className="text-[11px] text-ink-muted">Paid orders</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                    {reconciliation.paid_orders}
                  </dd>
                </div>
                <div className="rounded-xl border border-line bg-canvas p-4">
                  <dt className="text-[11px] text-ink-muted">Paid w/o credit</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                    {reconciliation.paid_orders_without_entitlement}
                  </dd>
                </div>
                <div className="rounded-xl border border-line bg-canvas p-4">
                  <dt className="text-[11px] text-ink-muted">Bookings w/o credit</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                    {reconciliation.confirmed_bookings_without_entitlement}
                  </dd>
                </div>
                <div className="rounded-xl border border-line bg-canvas p-4">
                  <dt className="text-[11px] text-ink-muted">Expired holds open</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-ink">
                    {reconciliation.expired_holds_still_open}
                  </dd>
                </div>
              </dl>
            ) : null}
          </section>

          {/* Colleges, Cohorts, Seats */}
          <section className="space-y-4 rounded-2xl border border-line bg-card p-6">
            <h2 className="text-[17px] font-semibold text-ink">
              Colleges, Cohorts & Sponsored Seats
            </h2>

            <div className="grid gap-4 lg:grid-cols-2">
              <form
                onSubmit={(e) => void handleCreateCollege(e)}
                className="space-y-3 rounded-xl border border-line bg-canvas p-4"
              >
                <p className="text-[13px] font-semibold text-ink">Add college</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="College name"
                    className="h-9.5 rounded-lg border border-line-strong bg-white px-3 text-[13px] outline-none focus:border-accent"
                  />
                  <input
                    type="text"
                    value={collegeDomain}
                    onChange={(e) => setCollegeDomain(e.target.value)}
                    placeholder="domain.edu (optional)"
                    className="h-9.5 rounded-lg border border-line-strong bg-white px-3 text-[13px] outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!token || busy === "college"}
                  className="h-9 rounded-lg bg-ink px-4 text-[12px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
                >
                  Create college
                </button>
              </form>

              <form
                onSubmit={(e) => void handleCreateCohort(e)}
                className="space-y-3 rounded-xl border border-line bg-canvas p-4"
              >
                <p className="text-[13px] font-semibold text-ink">Add cohort</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    required
                    value={cohortCollegeId}
                    onChange={(e) => setCohortCollegeId(e.target.value)}
                    className="h-9.5 rounded-lg border border-line-strong bg-white px-3 text-[13px] outline-none focus:border-accent"
                  >
                    <option value="">Select college</option>
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={cohortName}
                    onChange={(e) => setCohortName(e.target.value)}
                    placeholder="Class of 2027"
                    className="h-9.5 rounded-lg border border-line-strong bg-white px-3 text-[13px] outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!token || !cohortCollegeId || busy === "cohort"}
                  className="h-9 rounded-lg bg-ink px-4 text-[12px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
                >
                  Create cohort
                </button>
              </form>
            </div>

            {cohorts.length > 0 ? (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={selectedCohortId}
                    onChange={(e) => {
                      setSelectedCohortId(e.target.value);
                      setGeneratedCodes([]);
                    }}
                    className="h-9.5 rounded-lg border border-line-strong bg-canvas px-3 text-[13px]"
                  >
                    {cohorts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.college_name} — {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={inviteCount}
                    onChange={(e) => setInviteCount(Number(e.target.value) || 1)}
                    className="h-9.5 w-24 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[13px]"
                  />
                  <button
                    type="button"
                    disabled={!token || busy === "invites"}
                    onClick={() => void handleCreateInvites()}
                    className="h-9.5 rounded-lg bg-accent px-4 text-[12px] font-medium text-white hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
                  >
                    Generate invites
                  </button>
                </div>

                {generatedCodes.length > 0 ? (
                  <div className="rounded-xl border border-accent-border bg-accent-soft/60 p-3">
                    <p className="text-[12px] font-semibold text-accent">
                      One-time invite codes:
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {generatedCodes.map((c) => (
                        <code
                          key={c.seat_id}
                          className="rounded border border-accent-border bg-card px-2 py-1 font-mono text-[11px] text-ink"
                        >
                          {c.invite_code}
                        </code>
                      ))}
                    </div>
                  </div>
                ) : null}

                <ul className="divide-y divide-line rounded-xl border border-line">
                  {seats.map((seat) => (
                    <li
                      key={seat.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[12px]"
                    >
                      <span className="font-mono text-ink">{seat.id.slice(0, 12)}</span>
                      <span className="text-ink-muted">{humanizeSnake(seat.status)}</span>
                      {seat.status !== "revoked" && seat.status !== "used" ? (
                        <button
                          type="button"
                          disabled={busy === seat.id}
                          onClick={() => void handleRevokeSeat(seat.id)}
                          className="rounded border border-[#e7c5bd] bg-[#fdf5f3] px-2.5 py-1 text-[11px] font-medium text-[#b42318] hover:bg-[#fbe9e5] cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* Interrupted Sessions / Technical Issues */}
          <section className="space-y-4 rounded-2xl border border-line bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-semibold text-ink">
                Interrupted Sessions & Technical Issues ({issues.length})
              </h2>
              <select
                value={issueFilter}
                onChange={(e) => setIssueFilter(e.target.value as IssueStatusFilter | "")}
                className="h-9 rounded-lg border border-line-strong bg-canvas px-3 text-[12px]"
              >
                <option value="">All statuses</option>
                <option value="open">Open</option>
                <option value="reviewed">Reviewed</option>
                <option value="restored">Restored</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>

            {issues.length === 0 ? (
              <p className="text-[13px] text-ink-muted">No technical issues logged.</p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {issues.map((issue) => (
                  <li
                    key={issue.id}
                    className="flex flex-wrap items-start justify-between gap-4 p-4"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-ink">
                        {humanizeSnake(issue.type)}{" "}
                        <span className="font-mono text-[11px] font-normal text-ink-muted">
                          · {humanizeSnake(issue.resolution_status)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-secondary">
                        Student: {issue.student_name || issue.student_id.slice(0, 8)} ·{" "}
                        {formatIstDateTime(issue.occurred_at_utc)}
                      </p>
                      {issue.context_note ? (
                        <p className="mt-1.5 text-[13px] text-ink">
                          “{issue.context_note}”
                        </p>
                      ) : null}
                    </div>
                    {issue.resolution_status === "open" ? (
                      <div className="flex flex-wrap gap-2">
                        {(["reviewed", "restored", "dismissed"] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            disabled={busy === issue.id}
                            onClick={() => void handleResolveIssue(issue.id, status)}
                            className="h-8 rounded-lg border border-line-strong bg-canvas px-2.5 text-[11px] font-medium text-ink hover:bg-stone-soft cursor-pointer"
                          >
                            {humanizeSnake(status)}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
