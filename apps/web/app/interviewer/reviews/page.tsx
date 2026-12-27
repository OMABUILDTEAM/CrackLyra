"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listInterviewerBookings, type BookingResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShieldCheckIcon } from "@/components/ui/Icons";

export default function InterviewerReviewsPage() {
  const { token } = useAuth();
  const [bookings, setBookings] = useState<BookingResponse[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listInterviewerBookings(token)
      .then((res) => {
        if (!cancelled) {
          setBookings(res.items);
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Review Queue"
        title="Sessions Awaiting Review"
        description="Assigned interviews from GET /api/v1/bookings/interviewer. Structured feedback publishing and AI draft endpoints are planned for the next backend phase (REQ-10)."
      />

      {error ? <ErrorAlert error={error} /> : null}

      {loading ? (
        <LoadingPanel label="Loading assigned sessions" />
      ) : bookings.length === 0 ? (
        <EmptyState
          badge="REQ-10 · Human-verified"
          icon={<ShieldCheckIcon className="h-5 w-5" />}
          title="No assigned interviews in the queue"
          description="Confirmed and completed bookings will appear here with direct links to the live room."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-line bg-canvas font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Session (IST)</th>
                <th className="px-5 py-3 font-medium">Candidate</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Room</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bookings.map((b) => (
                <tr key={b.id} className="hover:bg-canvas/70">
                  <td className="px-5 py-3.5 font-medium text-ink">
                    {formatIstDateTime(b.start_at_utc)}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[12px] text-ink-secondary">
                    {b.student_id.slice(0, 8)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent">
                      {humanizeSnake(b.status)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link
                      href={`/interviewer/room/${b.id}`}
                      className="inline-flex h-8 items-center rounded-lg border border-line-strong bg-canvas px-3 text-[12px] font-medium text-ink hover:bg-stone-soft"
                    >
                      Open room
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
