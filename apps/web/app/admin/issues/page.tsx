"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  listIssues,
  resolveIssue,
  type IssueResponse,
  type IssueStatusFilter,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { CheckIcon, ShieldCheckIcon } from "@/components/ui/Icons";

export default function AdminIssuesPage() {
  const { token } = useAuth();
  const [issues, setIssues] = useState<IssueResponse[]>([]);
  const [filter, setFilter] = useState<IssueStatusFilter | "">("");
  const [loading, setLoading] = useState(Boolean(token));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setIssues((await listIssues(token, filter ? { status: filter } : {})).items);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [filter, token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listIssues(token, filter ? { status: filter } : {})
      .then((res) => {
        if (!cancelled) {
          setIssues(res.items);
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
  }, [filter, token]);

  const handleResolve = async (
    issueId: string,
    resolution_status: "reviewed" | "restored" | "dismissed"
  ) => {
    if (!token) return;
    setBusyId(issueId);
    setError(null);
    setNotice(null);
    try {
      await resolveIssue(token, issueId, { resolution_status });
      setNotice(`Issue marked as ${resolution_status}.`);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin · Safety & Support"
        title="Interrupted Sessions & Technical Issues"
        description="Review timestamped technical events and student context notes (REQ-09). Resolutions append directly to the audit log."
        actions={
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as IssueStatusFilter | "")}
            className="h-9.5 rounded-lg border border-line-strong bg-card px-3 text-[13px] text-ink outline-none focus:border-accent"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="reviewed">Reviewed</option>
            <option value="restored">Restored</option>
            <option value="dismissed">Dismissed</option>
          </select>
        }
      />

      {!token ? (
        <div className="rounded-xl border border-[#e5d1a8] bg-[#fefaf1] px-4 py-3 text-[13px] text-[#78350f]">
          Sign in with an admin token on{" "}
          <Link href="/login" className="font-medium underline">
            /login
          </Link>{" "}
          to review technical events.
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
        <LoadingPanel label="Loading technical issues" />
      ) : issues.length === 0 ? (
        <EmptyState
          icon={<ShieldCheckIcon className="h-5 w-5" />}
          title="No technical issues match this filter"
          description="Events logged from the live interview room (connection_lost, mic_muted, tab_hidden, device_error, reconnected) appear here for human review."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <ul className="divide-y divide-line">
            {issues.map((issue) => (
              <li
                key={issue.id}
                className="flex flex-wrap items-start justify-between gap-4 p-5 hover:bg-canvas/60"
              >
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-ink">
                      {humanizeSnake(issue.type)}
                    </span>
                    <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                      {humanizeSnake(issue.resolution_status)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-ink-muted">
                    Student: {issue.student_name || issue.student_id.slice(0, 8)} ·{" "}
                    {formatIstDateTime(issue.occurred_at_utc)} · Booking{" "}
                    <span className="font-mono">{issue.booking_id.slice(0, 8)}</span>
                  </p>
                  {issue.context_note ? (
                    <p className="mt-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] text-ink">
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
                        disabled={busyId === issue.id}
                        onClick={() => void handleResolve(issue.id, status)}
                        className="h-8.5 rounded-lg border border-line-strong bg-canvas px-3 text-[12px] font-medium text-ink hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
                      >
                        {humanizeSnake(status)}
                      </button>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
