"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { listResumes, type ResumeSummary } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { ArrowRightIcon, CalendarIcon, FileTextIcon } from "@/components/ui/Icons";

export default function StudentDashboardPage() {
  const { user, token } = useAuth();
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = await listResumes(token);
      setResumes(items);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    listResumes(token)
      .then((items) => {
        if (cancelled) return;
        setResumes(items);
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

  const greetingName = user?.full_name?.split(" ")[0] || "there";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            Student Dashboard
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Welcome, {greetingName}
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Manage your resumes, run ATS scans, and review grounded suggestions.
          </p>
        </div>

        <Link
          href="/student/resume"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-4 text-[14px] font-medium text-white transition-colors hover:bg-[#1e242c]"
        >
          New resume
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>

      {/* Live summary cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Resumes saved
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {loading ? "—" : resumes.length}
          </p>
          <p className="mt-1 text-[12px] text-ink-secondary">
            Live from <code className="font-mono">/api/v1/resumes</code>
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Live interviews
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink">
            Pending merge
          </p>
          <p className="mt-1 text-[12px] text-ink-secondary">
            Booking APIs live on <code className="font-mono">phase-3</code> branch
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Billing mode
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-ink">
            Test mode
          </p>
          <Link
            href="/student/billing"
            className="mt-1 inline-block text-[12px] font-medium text-accent hover:underline"
          >
            Open billing →
          </Link>
        </div>
      </div>

      {error ? <ErrorAlert error={error} onRetry={() => void load()} /> : null}

      {/* Resumes list */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-ink">
            Your resumes
          </h2>
          <Link
            href="/student/ats"
            className="text-[13px] font-medium text-accent hover:underline"
          >
            Open ATS Review →
          </Link>
        </div>

        {loading ? (
          <LoadingPanel label="Fetching resumes" />
        ) : resumes.length === 0 ? (
          <EmptyState
            icon={<FileTextIcon className="h-5 w-5" />}
            title="No resumes yet"
            description="Upload a text-based PDF (up to 5 MB) or build a resume from scratch to run your first honest ATS scan."
            action={
              <Link
                href="/student/resume"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-white hover:bg-[#1e242c]"
              >
                Upload or build resume
              </Link>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-card">
            <ul className="divide-y divide-line">
              {resumes.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-canvas"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-accent">
                      <FileTextIcon className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <p className="text-[14px] font-semibold text-ink">
                        Resume{" "}
                        <span className="font-mono text-[12px] font-normal text-ink-muted">
                          {item.id.slice(0, 8)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-secondary">
                        {item.source_type === "upload" ? "Uploaded PDF" : "Scratch draft"} ·{" "}
                        {item.word_count} words · Updated {formatIstDateTime(item.updated_at)}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/student/resume/${item.id}`}
                    className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-card px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-stone-soft"
                  >
                    Open workspace
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Honest pending card */}
      <section className="rounded-2xl border border-line bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-ink-secondary">
              <CalendarIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-ink">
                Live Human Interviews & Feedback Reports
              </h2>
              <p className="mt-1 max-w-2xl text-[13px] leading-[1.6] text-ink-secondary">
                Slot scheduling and booking endpoints are built on the unmerged{" "}
                <code className="font-mono text-[12px]">
                  feat/phase-3-booking-payments
                </code>{" "}
                branch, and live video room / feedback endpoints are not implemented yet.
              </p>
            </div>
          </div>
          <Link
            href="/student/interviews"
            className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-canvas px-3.5 text-[13px] font-medium text-ink hover:bg-stone-soft"
          >
            View status
          </Link>
        </div>
      </section>
    </div>
  );
}
