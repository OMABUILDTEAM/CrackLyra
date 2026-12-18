"use client";

import { useState } from "react";
import { Container } from "@/components/ui/Container";
import { AlertDotIcon, CheckIcon, ShieldCheckIcon, SparkIcon } from "@/components/ui/Icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import {
  GROUNDED_REWRITE_SAMPLE,
  JD_MATCH_KEYWORDS,
  READABILITY_CHECKS,
} from "@/lib/landing-data";

type ResumeTab = "readability" | "jd" | "rewrite";

const TABS: { id: ResumeTab; label: string }[] = [
  { id: "readability", label: "Readability & Sections" },
  { id: "jd", label: "JD Match" },
  { id: "rewrite", label: "Grounded AI Edit" },
];

export function ResumeIntelligence() {
  const [activeTab, setActiveTab] = useState<ResumeTab>("readability");

  return (
    <section id="resume" className="scroll-mt-20 border-b border-line py-20 sm:py-28">
      <Container>
        <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Narrative */}
          <div className="lg:col-span-5">
            <SectionHeader
              eyebrow="01 · Resume Intelligence"
              title="Honest ATS checks without inflated scores."
              description="CrackLyra separates document readability from job-description keyword overlap, labels every score as an estimate, and keeps AI edits grounded strictly in facts you provided."
            />

            <ul className="mt-8 space-y-4 border-t border-line pt-7 text-[15px] text-ink-secondary">
              <li className="flex items-start gap-3">
                <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <span>
                  <strong className="font-medium text-ink">Text-first extraction</strong> —
                  flags scanned or unreadable PDFs clearly before wasting an export.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <span>
                  <strong className="font-medium text-ink">Zero invented experience</strong> —
                  rewrites strengthen your real projects and degrees, never fabricated roles.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <CheckIcon className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <span>
                  <strong className="font-medium text-ink">1 free PDF export</strong> —
                  a failed export never consumes your free student allowance.
                </span>
              </li>
            </ul>
          </div>

          {/* Interactive inspector */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-[20px] border border-line-strong/80 bg-card shadow-[0_14px_40px_-24px_rgba(16,20,24,0.16)]">
              {/* Tabs */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 pt-3 sm:px-6"
                role="tablist"
                aria-label="Resume analysis views"
              >
                <div className="flex gap-1 overflow-x-auto">
                  {TABS.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative whitespace-nowrap px-3.5 pb-3 pt-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                          isActive
                            ? "text-ink"
                            : "text-ink-muted hover:text-ink-secondary"
                        }`}
                      >
                        {tab.label}
                        {isActive ? (
                          <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-accent" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                <span className="mb-2.5 hidden font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted sm:inline">
                  Sample scan
                </span>
              </div>

              {/* Panel content */}
              <div className="p-5 sm:p-7">
                {activeTab === "readability" ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                      <div>
                        <p className="text-[13px] font-medium text-ink-secondary">
                          Document readability & structure
                        </p>
                        <p className="mt-1 text-[12px] text-ink-muted">
                          Evaluated separately from job-description keyword match
                        </p>
                      </div>
                      <div className="flex items-baseline gap-1.5 rounded-xl border border-line bg-canvas px-3.5 py-2">
                        <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
                          84
                        </span>
                        <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">
                          est.
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 divide-y divide-line">
                      {READABILITY_CHECKS.map((item) => (
                        <div
                          key={item.label}
                          className="flex items-start gap-3.5 py-3.5 first:pt-1 last:pb-0"
                        >
                          {item.status === "pass" ? (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ecfdf5] text-[#047857]">
                              <CheckIcon className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#fef3c7] text-[#b45309]">
                              <AlertDotIcon className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <div>
                            <p className="text-[14px] font-medium text-ink">{item.label}</p>
                            <p className="mt-0.5 text-[13px] leading-[1.5] text-ink-secondary">
                              {item.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {activeTab === "jd" ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
                      <div>
                        <p className="text-[13px] font-medium text-ink-secondary">
                          Pasted role: Junior Full-Stack Developer
                        </p>
                        <p className="mt-1 text-[12px] text-ink-muted">
                          Direct overlap with skills and projects already in your resume
                        </p>
                      </div>
                      <span className="rounded-full border border-line bg-canvas px-3 py-1 font-mono text-[12px] font-medium tabular-nums text-ink">
                        6 / 8 matched
                      </span>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2.5">
                      {JD_MATCH_KEYWORDS.map((kw) => (
                        <span
                          key={kw.term}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium ${
                            kw.matched
                              ? "border-[#c8e3de] bg-accent-soft text-accent"
                              : "border-dashed border-[#d9c19c] bg-[#fefaf1] text-[#92400e]"
                          }`}
                        >
                          {kw.matched ? (
                            <CheckIcon className="h-3.5 w-3.5" />
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#b45309]" />
                          )}
                          {kw.term}
                        </span>
                      ))}
                    </div>

                    <div className="mt-6 rounded-xl border border-line bg-canvas p-4 text-[13px] leading-[1.55] text-ink-secondary">
                      <span className="font-medium text-ink">Next step:</span> Only add{" "}
                      <span className="font-medium text-ink">Unit testing</span> or{" "}
                      <span className="font-medium text-ink">API error handling</span> if
                      you have actually used them in a project or course.
                    </div>
                  </div>
                ) : null}

                {activeTab === "rewrite" ? (
                  <div>
                    <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                      <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                        <SparkIcon className="h-4 w-4 text-accent" />
                        {GROUNDED_REWRITE_SAMPLE.section}
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-accent">
                        Grounded diff
                      </span>
                    </div>

                    <div className="mt-5 space-y-3.5">
                      <div className="rounded-xl border border-line bg-canvas p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                          Original line
                        </p>
                        <p className="mt-2 text-[14px] leading-[1.6] text-ink-secondary line-through decoration-ink-muted/50">
                          {GROUNDED_REWRITE_SAMPLE.before}
                        </p>
                      </div>

                      <div className="rounded-xl border border-accent-border bg-accent-soft/60 p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
                          Suggested rewrite
                        </p>
                        <p className="mt-2 text-[14px] leading-[1.6] text-ink">
                          {GROUNDED_REWRITE_SAMPLE.after}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-line bg-canvas px-4 py-3 text-[12px] leading-[1.5] text-ink-secondary">
                      <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{GROUNDED_REWRITE_SAMPLE.groundingNote}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
