"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  listEntitlements,
  listMyBookings,
  listResumes,
  type BookingResponse,
  type EntitlementSummary,
  type ResumeSummary,
} from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatIstDateTime } from "@/lib/format";
import { EmptyState, ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ArrowRightIcon, CheckIcon, FileTextIcon } from "@/components/ui/Icons";

type StageState = "completed" | "current" | "upcoming";

interface JourneyStep {
  key: string;
  label: string;
  state: StageState;
  href: string;
  caption: string;
}

export default function StudentDashboardPage() {
  const { user, token } = useAuth();
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [bookings, setBookings] = useState<BookingResponse[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);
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
      const [resumeList, bookingList, ent] = await Promise.all([
        listResumes(token),
        listMyBookings(token),
        listEntitlements(token),
      ]);
      setResumes(resumeList);
      setBookings(bookingList.items);
      setEntitlements(ent);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([
      listResumes(token),
      listMyBookings(token),
      listEntitlements(token),
    ])
      .then(([resumeList, bookingList, ent]) => {
        if (cancelled) return;
        setResumes(resumeList);
        setBookings(bookingList.items);
        setEntitlements(ent);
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
  const hasResume = resumes.length > 0;
  const activeBooking = bookings.find((b) => b.status === "confirmed") ?? null;
  const completedBooking = bookings.find((b) => b.status === "completed") ?? null;
  const pendingHold = bookings.find((b) => b.status === "pending_payment") ?? null;

  // Derive ONE prominent next step from real backend workflow state
  const nextStep = !hasResume
    ? {
        eyebrow: "Stage 1 · Resume",
        title: "Upload or build your resume",
        description:
          "Start with a text-based PDF (or build from scratch) to run honest readability and job-description checks.",
        ctaLabel: "Finish resume scan",
        ctaHref: "/student/resume",
      }
    : pendingHold
      ? {
          eyebrow: "Stage 3 · Booking hold",
          title: "Complete your pending interview booking",
          description: `You have a slot hold for ${formatIstDateTime(pendingHold.start_at_utc)}. Confirm payment to lock it in.`,
          ctaLabel: "Review booking",
          ctaHref: "/student/interviews",
        }
      : activeBooking
        ? {
            eyebrow: "Stage 3 · Upcoming interview",
            title: "Prepare for your live practice interview",
            description: `Scheduled for ${formatIstDateTime(activeBooking.start_at_utc)}. Run a quick device check before joining.`,
            ctaLabel: "Open interview room",
            ctaHref: `/student/room/${activeBooking.id}`,
          }
        : completedBooking
          ? {
              eyebrow: "Stage 4 · Report",
              title: "Check your interview feedback status",
              description:
                "Your session is complete. Human-reviewed feedback reports appear once published by your interviewer.",
              ctaLabel: "View feedback",
              ctaHref: "/student/feedback",
            }
          : {
              eyebrow: "Stage 3 · Booking",
              title: "Choose your live interview slot",
              description:
                "Your resume is saved. Pick an IST slot with a human interviewer using a credit, college seat, or Razorpay checkout.",
              ctaLabel: "Choose interview slot",
              ctaHref: "/student/interviews",
            };

  const journeySteps: JourneyStep[] = [
    {
      key: "resume",
      label: "Resume & Match",
      state: hasResume ? "completed" : "current",
      href: hasResume ? `/student/resume/${resumes[0].id}` : "/student/resume",
      caption: hasResume ? `${resumes.length} saved` : "Upload PDF",
    },
    {
      key: "screening",
      label: "AI Screening",
      state: "upcoming",
      href: "/student/screening",
      caption: "Backend pending",
    },
    {
      key: "interview",
      label: "Booking & Live",
      state: completedBooking
        ? "completed"
        : activeBooking || pendingHold
          ? "current"
          : hasResume
            ? "current"
            : "upcoming",
      href: activeBooking ? `/student/room/${activeBooking.id}` : "/student/interviews",
      caption: activeBooking
        ? "Booked"
        : completedBooking
          ? "Completed"
          : "Pick IST slot",
    },
    {
      key: "report",
      label: "Report & Plan",
      state: completedBooking ? "current" : "upcoming",
      href: "/student/feedback",
      caption: completedBooking ? "Awaiting review" : "After call",
    },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Student Home"
        title={`Welcome, ${greetingName}`}
        description="Track your placement-preparation journey and follow one clear next step at every stage."
        actions={
          <Link
            href="/student/resume"
            className="inline-flex h-9.5 items-center gap-2 rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft"
          >
            New resume
          </Link>
        }
      />

      {error ? <ErrorAlert error={error} onRetry={() => void load()} /> : null}

      {/* Prominent "Your next step" hero */}
      <section className="rounded-2xl border border-ink bg-ink p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#66d1c6]">
              Your next step · {nextStep.eyebrow}
            </p>
            <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.025em] sm:text-[26px]">
              {nextStep.title}
            </h2>
            <p className="mt-2 text-[14px] leading-[1.6] text-[#c7cdd6]">
              {nextStep.description}
            </p>
          </div>
          <Link
            href={nextStep.ctaHref}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-white px-5 text-[14px] font-medium text-ink transition-colors hover:bg-[#f2f0eb]"
          >
            {nextStep.ctaLabel}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* 4-stage Journey Tracker */}
      <section aria-label="Preparation journey">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {journeySteps.map((step, index) => (
            <Link
              key={step.key}
              href={step.href}
              className={`group rounded-xl border p-4 transition-colors ${
                step.state === "completed"
                  ? "border-accent-border bg-accent-soft/50"
                  : step.state === "current"
                    ? "border-ink bg-card shadow-[0_1px_2px_rgba(16,20,24,0.06)]"
                    : "border-line bg-card hover:border-line-strong"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  0{index + 1}
                </span>
                {step.state === "completed" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] px-2 py-0.5 text-[10px] font-medium text-[#047857]">
                    <CheckIcon className="h-3 w-3" />
                    Done
                  </span>
                ) : step.state === "current" ? (
                  <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">
                    Current
                  </span>
                ) : (
                  <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                    Next
                  </span>
                )}
              </div>
              <p className="mt-3 text-[14px] font-semibold text-ink group-hover:text-accent">
                {step.label}
              </p>
              <p className="mt-0.5 text-[12px] text-ink-secondary">{step.caption}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Live progress metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Resumes saved"
          value={loading ? "—" : resumes.length}
          hint="Live from /api/v1/resumes"
        />
        <StatCard
          label="Credits available"
          value={entitlements ? entitlements.available : "—"}
          hint="From /api/v1/entitlements"
          tone={entitlements && entitlements.available > 0 ? "accent" : "default"}
        />
        <StatCard
          label="Interview bookings"
          value={loading ? "—" : bookings.length}
          hint={activeBooking ? "1 confirmed upcoming" : "No active call"}
        />
        <StatCard
          label="Feedback status"
          value={completedBooking ? "In review" : "—"}
          hint="Target turnaround ≤ 48h"
        />
      </div>

      {/* Recent resumes */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-ink">Recent resumes</h2>
          <Link
            href="/student/ats"
            className="text-[13px] font-medium text-accent hover:underline"
          >
            Open ATS Review →
          </Link>
        </div>

        {loading ? (
          <LoadingPanel label="Loading resumes" />
        ) : resumes.length === 0 ? (
          <EmptyState
            icon={<FileTextIcon className="h-5 w-5" />}
            title="No resumes yet"
            description="Upload a text-based PDF (up to 5 MB) or build a resume from scratch to start your placement journey."
            action={
              <Link
                href="/student/resume"
                className="inline-flex h-9.5 items-center rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c]"
              >
                Upload or build resume
              </Link>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-card">
            <ul className="divide-y divide-line">
              {resumes.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-canvas"
                >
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
                  <Link
                    href={`/student/resume/${item.id}`}
                    className="inline-flex h-8.5 items-center rounded-lg border border-line-strong bg-card px-3 text-[12px] font-medium text-ink hover:bg-stone-soft"
                  >
                    Open workspace
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
