"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listMyBookings, type BookingResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime, humanizeSnake } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShieldCheckIcon } from "@/components/ui/Icons";

export default function StudentFeedbackPage() {
  const { token } = useAuth();
  const [bookings, setBookings] = useState<BookingResponse[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listMyBookings(token)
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

  const completedOrConfirmed = bookings.filter(
    (b) => b.status === "completed" || b.status === "confirmed"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Feedback & Improvement Plan"
        title="Interview Feedback Reports"
        description="Per REQ-10, reports remain hidden while in draft (`awaiting_review`). Only your human interviewer can verify notes, set the outcome, and publish exercises."
        actions={
          <Link
            href="/student/interviews"
            className="inline-flex h-9.5 items-center rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft"
          >
            View bookings
          </Link>
        }
      />

      {error ? <ErrorAlert error={error} /> : null}

      {loading ? (
        <LoadingPanel label="Loading interview history" />
      ) : completedOrConfirmed.length === 0 ? (
        <EmptyState
          badge="REQ-10 · Human-reviewed"
          icon={<ShieldCheckIcon className="h-5 w-5" />}
          title="No published feedback reports yet"
          description="Once you complete a live practice interview and the interviewer publishes your reviewed scorecard (target: within 48 hours), it will appear here. Feedback publishing APIs are planned for the next backend phase."
          action={
            <Link
              href="/student/interviews"
              className="inline-flex h-9.5 items-center rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c]"
            >
              Book a practice interview
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card">
          <div className="border-b border-line px-5 py-3.5 text-[13px] font-semibold text-ink">
            Your sessions ({completedOrConfirmed.length})
          </div>
          <ul className="divide-y divide-line">
            {completedOrConfirmed.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div>
                  <p className="text-[14px] font-semibold text-ink">
                    {formatIstDateTime(b.start_at_utc)}
                  </p>
                  <p className="mt-0.5 font-mono text-[12px] text-ink-muted">
                    Booking {b.id.slice(0, 8)} · {humanizeSnake(b.status)}
                  </p>
                </div>
                <span className="rounded-full border border-[#d9c19c] bg-[#fefaf1] px-2.5 py-0.5 text-[11px] font-medium text-[#92400e]">
                  {b.status === "completed" ? "Awaiting review" : "Scheduled"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
