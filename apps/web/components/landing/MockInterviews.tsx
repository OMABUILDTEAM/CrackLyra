"use client";

import { useState } from "react";
import { Container } from "@/components/ui/Container";
import { CheckIcon, ClockIcon } from "@/components/ui/Icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { MOCK_TRACKS, type MockTrack } from "@/lib/landing-data";

export function MockInterviews() {
  const [selectedId, setSelectedId] = useState<MockTrack["id"]>("technical");
  const activeTrack =
    MOCK_TRACKS.find((track) => track.id === selectedId) ?? MOCK_TRACKS[0];

  return (
    <section
      id="interviews"
      className="scroll-mt-20 border-b border-line bg-stone-soft/55 py-20 sm:py-28"
    >
      <Container>
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <SectionHeader
            eyebrow="02 · AI Mock Interviews"
            title="Practice the questions that actually trip candidates up."
            description="Run focused rehearsals before meeting a real interviewer. Get calm, rubric-based feedback on structure, depth, and clarity—tailored to your projects and target role."
          />

          {/* Track switcher */}
          <div
            className="inline-flex w-fit flex-wrap gap-1 rounded-xl border border-line bg-card p-1"
            role="tablist"
            aria-label="Interview practice tracks"
          >
            {MOCK_TRACKS.map((track) => {
              const isActive = track.id === activeTrack.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedId(track.id)}
                  className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition-all cursor-pointer ${
                    isActive
                      ? "bg-ink text-white shadow-xs"
                      : "text-ink-secondary hover:bg-canvas hover:text-ink"
                  }`}
                >
                  {track.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace frame */}
        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          {/* Prompt card */}
          <div className="flex flex-col justify-between rounded-[20px] border border-line-strong/80 bg-card p-6 shadow-[0_12px_36px_-24px_rgba(16,20,24,0.14)] sm:p-8 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-accent">
                  {activeTrack.label} round · Sample prompt
                </span>
                <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-muted">
                  <ClockIcon className="h-3.5 w-3.5" />
                  {activeTrack.duration}
                </span>
              </div>

              <h3 className="mt-6 text-[22px] font-semibold leading-[1.35] tracking-[-0.02em] text-ink sm:text-[26px]">
                “{activeTrack.prompt}”
              </h3>

              <div className="mt-7 rounded-xl border border-line bg-canvas p-4 sm:p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                  Guidance before you answer
                </p>
                <p className="mt-2 text-[14px] leading-[1.6] text-ink-secondary">
                  {activeTrack.candidateCue}
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-[13px] text-ink-muted">
              <span>Focus: {activeTrack.focus}</span>
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink">
                AI prep preview
              </span>
            </div>
          </div>

          {/* Rubric card */}
          <div className="rounded-[20px] border border-line-strong/80 bg-card p-6 shadow-[0_12px_36px_-24px_rgba(16,20,24,0.14)] sm:p-8 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <p className="text-[14px] font-semibold text-ink">Practice rubric</p>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                Illustrative
              </span>
            </div>

            <ul className="mt-5 space-y-4">
              {activeTrack.rubric.map((row) => (
                <li
                  key={row.criterion}
                  className="rounded-xl border border-line bg-canvas p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[14px] font-medium text-ink">
                      {row.criterion}
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        row.met
                          ? "bg-[#ecfdf5] text-[#047857]"
                          : "bg-[#fef3c7] text-[#b45309]"
                      }`}
                    >
                      {row.met ? <CheckIcon className="h-3 w-3" /> : null}
                      {row.met ? "Strong" : "Refine"}
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] leading-[1.55] text-ink-secondary">
                    {row.note}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
