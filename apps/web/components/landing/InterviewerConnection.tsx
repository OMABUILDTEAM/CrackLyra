"use client";

import { useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  ShieldCheckIcon,
  VideoOffIcon,
} from "@/components/ui/Icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { INTERVIEW_SLOTS } from "@/lib/landing-data";

type BookingMode = "individual" | "college";

export function InterviewerConnection() {
  const [selectedSlotId, setSelectedSlotId] = useState(INTERVIEW_SLOTS[0].id);
  const [bookingMode, setBookingMode] = useState<BookingMode>("individual");

  const activeSlot =
    INTERVIEW_SLOTS.find((slot) => slot.id === selectedSlotId) ?? INTERVIEW_SLOTS[0];

  return (
    <section
      id="real-interviewers"
      className="scroll-mt-20 border-b border-line py-20 sm:py-28"
    >
      <Container>
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Interactive slot booking card */}
          <div className="order-2 lg:order-1 lg:col-span-6">
            <div className="overflow-hidden rounded-[20px] border border-line-strong/80 bg-card shadow-[0_14px_40px_-24px_rgba(16,20,24,0.16)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-5 py-4 sm:px-6">
                <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                  <CalendarIcon className="h-4 w-4 text-accent" />
                  Select a slot (IST)
                </div>

                {/* Mode switcher */}
                <div
                  className="inline-flex rounded-lg border border-line bg-card p-0.5 text-[12px]"
                  role="group"
                  aria-label="Booking type"
                >
                  <button
                    type="button"
                    onClick={() => setBookingMode("individual")}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      bookingMode === "individual"
                        ? "bg-ink text-white"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    Individual
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingMode("college")}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      bookingMode === "college"
                        ? "bg-ink text-white"
                        : "text-ink-secondary hover:text-ink"
                    }`}
                  >
                    College seat
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="space-y-2.5">
                  {INTERVIEW_SLOTS.map((slot) => {
                    const isSelected = slot.id === activeSlot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => setSelectedSlotId(slot.id)}
                        className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                          isSelected
                            ? "border-accent bg-accent-soft/60 shadow-[0_0_0_1px_var(--accent)]"
                            : "border-line bg-canvas hover:border-line-strong hover:bg-card"
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <div
                            className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border font-mono ${
                              isSelected
                                ? "border-accent-border bg-card text-accent"
                                : "border-line bg-card text-ink-secondary"
                            }`}
                          >
                            <span className="text-[10px] uppercase leading-none">
                              {slot.day}
                            </span>
                            <span className="mt-1 text-[13px] font-semibold leading-none text-ink">
                              {slot.dateLabel.split(" ")[0]}
                            </span>
                          </div>
                          <div>
                            <p className="text-[14px] font-semibold text-ink">
                              {slot.interviewer}
                            </p>
                            <p className="mt-0.5 text-[12px] text-ink-secondary">
                              {slot.role} · {slot.format}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="font-mono text-[12px] font-medium tabular-nums text-ink">
                            {slot.timeIst}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            {isSelected ? "Selected" : "Open"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Summary footer */}
                <div className="mt-5 rounded-xl border border-line bg-canvas p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[12px] text-ink-muted">
                        {bookingMode === "college"
                          ? "Sponsored cohort seat"
                          : "Razorpay checkout (INR)"}
                      </p>
                      <p className="mt-0.5 text-[14px] font-semibold text-ink">
                        {bookingMode === "college"
                          ? "₹0 due · Checkout bypassed"
                          : "Single slot lock · No double booking"}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                      Sample slots
                    </span>
                  </div>
                </div>

                <div className="mt-5">
                  <LinkButton href="/signup" variant="primary" size="md" className="w-full">
                    {bookingMode === "college"
                      ? `Continue with ${activeSlot.dateLabel} seat`
                      : `Reserve ${activeSlot.dateLabel}, ${activeSlot.timeIst}`}
                    <ArrowRightIcon className="h-4 w-4" />
                  </LinkButton>
                </div>
              </div>
            </div>
          </div>

          {/* Narrative */}
          <div className="order-1 lg:order-2 lg:col-span-6">
            <SectionHeader
              eyebrow="03 · Real Interviewer Connection"
              title="Real human judgment, scheduled on your time."
              description="Move beyond solo practice when you are ready. Book a 1-on-1 live interview in Indian Standard Time with an experienced interviewer who reads your resume beforehand and publishes a reviewed report."
            />

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-card p-5">
                <VideoOffIcon className="h-5 w-5 text-accent" />
                <h3 className="mt-3 text-[15px] font-semibold text-ink">
                  Privacy-first rooms
                </h3>
                <p className="mt-1.5 text-[13px] leading-[1.55] text-ink-secondary">
                  Video recording is off in Release 1. Network drops log fair technical
                  events—never automatic cheating scores.
                </p>
              </div>
              <div className="rounded-xl border border-line bg-card p-5">
                <ShieldCheckIcon className="h-5 w-5 text-accent" />
                <h3 className="mt-3 text-[15px] font-semibold text-ink">
                  Human-reviewed reports
                </h3>
                <p className="mt-1.5 text-[13px] leading-[1.55] text-ink-secondary">
                  AI may help draft notes, but only your interviewer verifies the rubric,
                  sets the outcome, and publishes exercises.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2.5 text-[13px] text-ink-secondary">
              <CheckIcon className="h-4 w-4 shrink-0 text-accent" />
              <span>
                Under the working rule, an unsuccessful 1st attempt unlocks{" "}
                <strong className="font-medium text-ink">1 included retry</strong>.
              </span>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
