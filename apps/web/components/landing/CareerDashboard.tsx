"use client";

import { useState } from "react";
import { Container } from "@/components/ui/Container";
import { CheckIcon, FileTextIcon } from "@/components/ui/Icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { DASHBOARD_EXERCISES } from "@/lib/landing-data";

type DashboardView = "overview" | "resume" | "feedback";

const VIEWS: { id: DashboardView; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "resume", label: "Resume status" },
  { id: "feedback", label: "Feedback & exercises" },
];

export function CareerDashboard() {
  const [view, setView] = useState<DashboardView>("overview");

  return (
    <section
      id="dashboard"
      className="scroll-mt-20 border-b border-line bg-stone-soft/45 py-20 sm:py-28"
    >
      <Container>
        <SectionHeader
          eyebrow="04 · Career Preparation Dashboard"
          title="One calm workspace from first draft to live feedback."
          description="Track resume readiness, upcoming IST bookings, device checks, retry eligibility, and published interviewer exercises without juggling spreadsheets or scattered notes."
          align="center"
        />

        {/* Browser-style application frame */}
        <div className="mt-12 overflow-hidden rounded-[22px] border border-line-strong/85 bg-card shadow-[0_24px_64px_-32px_rgba(16,20,24,0.18)]">
          {/* App topbar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-canvas px-5 py-3.5 sm:px-7">
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
                <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
                <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
              </div>
              <span className="text-[13px] font-medium text-ink">
                Student Portal · CrackLyra
              </span>
            </div>

            <span className="rounded-md border border-line bg-card px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-ink-muted">
              Illustrative dashboard
            </span>
          </div>

          <div className="grid lg:grid-cols-12">
            {/* Sidebar nav */}
            <aside className="border-b border-line bg-canvas/60 p-4 lg:col-span-3 lg:border-b-0 lg:border-r lg:p-5">
              <p className="mb-3 hidden font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted lg:block">
                Workspace views
              </p>
              <div className="flex gap-1.5 overflow-x-auto lg:flex-col">
                {VIEWS.map((item) => {
                  const isActive = view === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setView(item.id)}
                      className={`whitespace-nowrap rounded-lg px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors cursor-pointer ${
                        isActive
                          ? "bg-card text-ink shadow-[0_1px_2px_rgba(16,20,24,0.06)] ring-1 ring-line-strong/80"
                          : "text-ink-secondary hover:bg-card/70 hover:text-ink"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 hidden rounded-xl border border-line bg-card p-4 lg:block">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Retry policy
                </p>
                <p className="mt-1.5 text-[13px] font-medium text-ink">
                  1 included retry
                </p>
                <p className="mt-1 text-[12px] leading-[1.5] text-ink-secondary">
                  Unlocks automatically if your first attempt is marked unsuccessful.
                </p>
              </div>
            </aside>

            {/* Main dashboard view */}
            <div className="p-5 sm:p-7 lg:col-span-9">
              {view === "overview" ? (
                <div className="space-y-6">
                  {/* Stat strip */}
                  <div className="grid gap-3.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <p className="text-[12px] text-ink-muted">Free resume export</p>
                      <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-ink">
                        1 remaining
                      </p>
                      <p className="mt-1 text-[12px] text-accent">Ready to export PDF</p>
                    </div>
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <p className="text-[12px] text-ink-muted">Upcoming session</p>
                      <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-ink">
                        26 Dec
                      </p>
                      <p className="mt-1 text-[12px] text-ink-secondary">
                        5:00 PM IST · Confirmed
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <p className="text-[12px] text-ink-muted">Feedback status</p>
                      <p className="mt-2 text-xl font-semibold tracking-[-0.015em] text-ink">
                        Awaiting call
                      </p>
                      <p className="mt-1 text-[12px] text-ink-secondary">
                        Target review ≤ 48 hrs
                      </p>
                    </div>
                  </div>

                  {/* Action checklist */}
                  <div className="rounded-xl border border-line bg-card">
                    <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                      <p className="text-[13px] font-semibold text-ink">
                        Recommended next steps
                      </p>
                      <span className="font-mono text-[11px] text-ink-muted">
                        3 items
                      </span>
                    </div>
                    <ul className="divide-y divide-line">
                      {DASHBOARD_EXERCISES.map((task) => (
                        <li
                          key={task.title}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line-strong bg-canvas">
                              <CheckIcon className="h-3 w-3 text-transparent" />
                            </span>
                            <div>
                              <p className="text-[14px] font-medium text-ink">
                                {task.title}
                              </p>
                              <p className="mt-0.5 text-[12px] text-ink-muted">
                                {task.source}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                            {task.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {view === "resume" ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-line bg-canvas p-5">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent">
                        <FileTextIcon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[15px] font-semibold text-ink">
                          Priya_Junior_Dev_v1.pdf
                        </p>
                        <p className="mt-1 text-[13px] text-ink-secondary">
                          Single-column layout · Readable text verified · 2 project entries
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#ecfdf5] px-3 py-1 text-[12px] font-medium text-[#047857]">
                      Free allowance preserved
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-line p-5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        Readability estimate
                      </p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                        84 / 100
                      </p>
                      <p className="mt-2 text-[13px] text-ink-secondary">
                        Contact, education, skills, and project headings extracted cleanly.
                      </p>
                    </div>
                    <div className="rounded-xl border border-line p-5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        Job-description overlap
                      </p>
                      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
                        75%
                      </p>
                      <p className="mt-2 text-[13px] text-ink-secondary">
                        6 of 8 role terms present. Missing keywords highlighted separately.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {view === "feedback" ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-accent-border bg-accent-soft/60 p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
                      Sample published report
                    </p>
                    <p className="mt-2 text-[16px] font-semibold text-ink">
                      Clear project ownership — deepen error-handling trade-offs
                    </p>
                    <p className="mt-2 text-[14px] leading-[1.6] text-ink-secondary">
                      Reports remain hidden while in draft (`awaiting_review`). Only your
                      human interviewer can verify notes, set the outcome, and publish your
                      improvement plan.
                    </p>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <p className="text-[12px] font-semibold text-ink">Strengths noted</p>
                      <ul className="mt-2.5 space-y-2 text-[13px] text-ink-secondary">
                        <li className="flex items-start gap-2">
                          <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>Explained database schema clearly using own project.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>Structured answers concisely without rushing.</span>
                        </li>
                      </ul>
                    </div>
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <p className="text-[12px] font-semibold text-ink">
                        Practice exercises
                      </p>
                      <ul className="mt-2.5 space-y-2 text-[13px] text-ink-secondary">
                        <li>• Practice explaining API timeout & retry handling.</li>
                        <li>• Add 1 test-case walkthrough for your task board API.</li>
                      </ul>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
