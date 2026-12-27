"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createCollegeInvites,
  createMyCollegeCohort,
  getCohortProgress,
  listCollegeCohortSeats,
  listMyCollegeCohorts,
  type CohortProgressResponse,
  type CohortResponse,
  type InviteCodeItem,
  type SeatResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { CheckIcon, ShieldCheckIcon } from "@/components/ui/Icons";

export default function CollegeDashboardPage() {
  const { user, token } = useAuth();
  const [cohorts, setCohorts] = useState<CohortResponse[]>([]);
  const [selectedCohortId, setSelectedCohortId] = useState<string>("");
  const [seats, setSeats] = useState<SeatResponse[]>([]);
  const [progress, setProgress] = useState<CohortProgressResponse | null>(null);
  const [newCodes, setNewCodes] = useState<InviteCodeItem[]>([]);

  const [cohortName, setCohortName] = useState("");
  const [inviteCount, setInviteCount] = useState(5);
  const [loading, setLoading] = useState(Boolean(token));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCohorts = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await listMyCollegeCohorts(token);
      setCohorts(res.items);
      if (res.items.length > 0) {
        setSelectedCohortId((prev) => prev || res.items[0].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listMyCollegeCohorts(token)
      .then((res) => {
        if (cancelled) return;
        setCohorts(res.items);
        if (res.items.length > 0) {
          setSelectedCohortId((prev) => prev || res.items[0].id);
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
  }, [token]);

  const loadCohortDetail = useCallback(
    async (cohortId: string) => {
      if (!token || !cohortId) return;
      setError(null);
      try {
        const [seatList, prog] = await Promise.all([
          listCollegeCohortSeats(token, cohortId),
          getCohortProgress(token, cohortId),
        ]);
        setSeats(seatList.items);
        setProgress(prog);
      } catch (err) {
        setError(err);
      }
    },
    [token]
  );

  useEffect(() => {
    if (!token || !selectedCohortId) return;
    let cancelled = false;
    Promise.all([
      listCollegeCohortSeats(token, selectedCohortId),
      getCohortProgress(token, selectedCohortId),
    ])
      .then(([seatList, prog]) => {
        if (cancelled) return;
        setSeats(seatList.items);
        setProgress(prog);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCohortId, token]);

  const handleCreateCohort = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !cohortName.trim()) return;
    setBusy("cohort");
    setError(null);
    setNotice(null);
    try {
      const created = await createMyCollegeCohort(token, { name: cohortName.trim() });
      setCohortName("");
      setSelectedCohortId(created.id);
      setNotice(`Cohort "${created.name}" created.`);
      await loadCohorts();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const handleCreateInvites = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !selectedCohortId) return;
    setBusy("invites");
    setError(null);
    setNotice(null);
    try {
      const res = await createCollegeInvites(token, selectedCohortId, {
        count: inviteCount,
      });
      setNewCodes(res.items);
      setNotice(`Generated ${res.count} invite code(s). Copy them now — shown once.`);
      await loadCohortDetail(selectedCohortId);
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
            College Coordinator Portal
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Welcome, {user?.full_name || "Coordinator"}
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Manage cohorts, one-time invite codes, sponsored seats, and aggregate
            progress.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCohorts()}
          disabled={!token || loading}
          className="h-9.5 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
        >
          Refresh
        </button>
      </div>

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Auth guard is paused for local testing. Sign in with a college coordinator token
          on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to manage cohorts and sponsored seats.
        </div>
      ) : null}

      {error ? <ErrorAlert error={error} onRetry={() => void loadCohorts()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-4 py-3 text-[13px] font-medium text-accent">
          <CheckIcon className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Create cohort */}
      <form
        onSubmit={(e) => void handleCreateCohort(e)}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-6"
      >
        <div className="min-w-[220px] flex-1">
          <label htmlFor="cohortName" className="block text-[13px] font-medium text-ink">
            Create new cohort
          </label>
          <input
            id="cohortName"
            type="text"
            required
            value={cohortName}
            onChange={(e) => setCohortName(e.target.value)}
            placeholder="Class of 2027 — CSE"
            className="mt-1.5 h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink outline-none focus:border-accent focus:bg-white"
          />
        </div>
        <button
          type="submit"
          disabled={!token || busy === "cohort"}
          className="h-10 rounded-lg bg-ink px-5 text-[13px] font-medium text-white hover:bg-[#1e242c] disabled:opacity-55 cursor-pointer"
        >
          {busy === "cohort" ? "Creating..." : "Create cohort"}
        </button>
      </form>

      {/* Cohorts list + selected detail */}
      {loading ? (
        <LoadingPanel label="Loading cohorts" />
      ) : cohorts.length === 0 ? (
        <EmptyState
          icon={<ShieldCheckIcon className="h-5 w-5" />}
          title="No cohorts yet"
          description="Create your first batch above to generate sponsored seat invites and track aggregate readiness."
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {cohorts.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCohortId(c.id);
                  setNewCodes([]);
                }}
                className={`rounded-lg border px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                  selectedCohortId === c.id
                    ? "border-ink bg-ink text-white"
                    : "border-line-strong bg-card text-ink-secondary hover:text-ink"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {progress ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-card p-4">
                <p className="text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                  Total seats
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-ink">
                  {progress.total_seats}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-card p-4">
                <p className="text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                  Available / Claimed
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-ink">
                  {progress.available} / {progress.claimed}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-card p-4">
                <p className="text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                  Used / Revoked
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-ink">
                  {progress.used} / {progress.revoked}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-card p-4">
                <p className="text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                  Interviews (Conf / Done)
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-accent">
                  {progress.bookings_confirmed} / {progress.bookings_completed}
                </p>
              </div>
            </div>
          ) : null}

          {/* Generate invites */}
          <form
            onSubmit={(e) => void handleCreateInvites(e)}
            className="rounded-2xl border border-line bg-card p-6"
          >
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="inviteCount"
                  className="block text-[13px] font-medium text-ink"
                >
                  Generate sponsored seat invites (1–200)
                </label>
                <input
                  id="inviteCount"
                  type="number"
                  min={1}
                  max={200}
                  value={inviteCount}
                  onChange={(e) => setInviteCount(Number(e.target.value) || 1)}
                  className="mt-1.5 h-10 w-32 rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[13px] text-ink outline-none focus:border-accent focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={!token || busy === "invites"}
                className="h-10 rounded-lg bg-accent px-5 text-[13px] font-medium text-white hover:bg-accent-hover disabled:opacity-55 cursor-pointer"
              >
                {busy === "invites" ? "Generating..." : "Generate codes"}
              </button>
            </div>

            {newCodes.length > 0 ? (
              <div className="mt-5 rounded-xl border border-accent-border bg-accent-soft/60 p-4">
                <p className="text-[12px] font-semibold text-accent">
                  One-time invite codes (save now — stored only as hashes):
                </p>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {newCodes.map((item) => (
                    <li
                      key={item.seat_id}
                      className="rounded-lg border border-accent-border bg-card px-3 py-2 font-mono text-[12px] text-ink"
                    >
                      {item.invite_code}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </form>

          {/* Seats list */}
          <section className="overflow-hidden rounded-2xl border border-line bg-card">
            <div className="border-b border-line px-5 py-3.5 text-[14px] font-semibold text-ink">
              Seats ({seats.length})
            </div>
            {seats.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-ink-muted">
                No seats generated for this cohort yet.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {seats.map((seat) => (
                  <li
                    key={seat.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[13px]"
                  >
                    <span className="font-mono text-[12px] text-ink">
                      {seat.id.slice(0, 12)}
                    </span>
                    <span className="text-ink-muted">
                      {seat.claimed_by_student_id
                        ? `Claimed by ${seat.claimed_by_student_id.slice(0, 8)}`
                        : "Unclaimed"}
                    </span>
                    <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {humanizeSnake(seat.status)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
