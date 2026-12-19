import { LinkButton } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  FileTextIcon,
  VideoOffIcon,
} from "@/components/ui/Icons";

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line pb-20 pt-14 sm:pb-24 sm:pt-20 lg:pb-28 lg:pt-24">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-hairline-grid [mask-image:linear-gradient(to_bottom,black,transparent)]"
        aria-hidden="true"
      />

      <Container className="relative">
        <div className="grid items-center gap-14 lg:grid-cols-12 lg:gap-12">
          {/* Copy column */}
          <div className="lg:col-span-6 xl:col-span-6">
            <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-accent-border bg-accent-soft px-3 py-1 text-[12px] font-medium text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              AI-powered career preparation
            </div>

            <h1 className="animate-fade-up-delay-1 mt-6 text-[42px] font-semibold leading-[1.06] tracking-[-0.04em] text-ink sm:text-[54px] lg:text-[60px]">
              Your Career.
              <span className="block text-ink-muted">Your Next Opportunity.</span>
            </h1>

            <p className="animate-fade-up-delay-2 mt-6 max-w-[50ch] text-[17px] leading-[1.65] text-ink-secondary sm:text-[18px]">
              Build a stronger resume, practice interviews with AI, and connect with
              real interviewers to accelerate your career.
            </p>

            <div className="animate-fade-up-delay-3 mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <LinkButton href="/signup" variant="primary" size="lg">
                Get Started
                <ArrowRightIcon className="h-4 w-4" />
              </LinkButton>
              <LinkButton href="#interviews" variant="secondary" size="lg">
                Explore Interviews
              </LinkButton>
            </div>

            <dl className="animate-fade-up-delay-3 mt-10 flex flex-wrap gap-x-7 gap-y-3 border-t border-line pt-6 text-[13px] text-ink-secondary">
              <div className="flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-accent" />
                <dt className="sr-only">Resume allowance</dt>
                <dd>1 free ATS-friendly PDF</dd>
              </div>
              <div className="flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-accent" />
                <dt className="sr-only">Timezone</dt>
                <dd>Live sessions in IST</dd>
              </div>
              <div className="flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-accent" />
                <dt className="sr-only">Privacy</dt>
                <dd>No video recording in Release 1</dd>
              </div>
            </dl>
          </div>

          {/* Tactile workspace preview */}
          <div className="lg:col-span-6 xl:col-span-6">
            <div className="animate-fade-up-delay-2 relative mx-auto w-full max-w-[540px] lg:ml-auto lg:mr-0">
              {/* Subtle backing layer */}
              <div
                className="absolute -inset-2 rounded-[26px] border border-line/80 bg-stone-soft/50 sm:-inset-3"
                aria-hidden="true"
              />

              <div className="relative overflow-hidden rounded-[20px] border border-line-strong/80 bg-card shadow-[0_20px_60px_-28px_rgba(16,20,24,0.18)]">
                {/* Window header */}
                <div className="flex items-center justify-between border-b border-line bg-canvas/80 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ink text-[11px] font-semibold text-white">
                      CL
                    </span>
                    <span className="text-[13px] font-medium text-ink">
                      Candidate Workspace
                    </span>
                  </div>
                  <span className="rounded-md border border-line bg-card px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-ink-muted">
                    Sample preview
                  </span>
                </div>

                {/* Body */}
                <div className="space-y-4 p-5 sm:p-6">
                  {/* Profile context */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        Target role
                      </p>
                      <p className="mt-0.5 text-[16px] font-semibold tracking-[-0.01em] text-ink">
                        Junior Software Developer
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[12px] font-medium text-[#047857]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#047857]" />
                      Free export ready
                    </span>
                  </div>

                  {/* Two honest resume metrics */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink-secondary">
                          <FileTextIcon className="h-3.5 w-3.5 text-accent" />
                          Readability
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                          Estimate
                        </span>
                      </div>
                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
                          84
                        </span>
                        <span className="text-[12px] text-ink-muted">/ 100</span>
                      </div>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-line">
                        <div className="h-full w-[84%] rounded-full bg-accent" />
                      </div>
                    </div>

                    <div className="rounded-xl border border-line bg-canvas p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-medium text-ink-secondary">
                          JD keyword match
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#b45309]">
                          2 gaps
                        </span>
                      </div>
                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
                          6 / 8
                        </span>
                        <span className="text-[12px] text-ink-muted">matched</span>
                      </div>
                      <div className="mt-2.5 flex gap-1">
                        {[1, 2, 3, 4, 5, 6].map((slot) => (
                          <span key={slot} className="h-1.5 flex-1 rounded-full bg-ink" />
                        ))}
                        <span className="h-1.5 flex-1 rounded-full bg-line-strong" />
                        <span className="h-1.5 flex-1 rounded-full bg-line-strong" />
                      </div>
                    </div>
                  </div>

                  {/* Upcoming live interview row */}
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-accent-border bg-accent-soft/65 p-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-card text-accent">
                        <CalendarIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-ink">
                          Live practice interview
                        </p>
                        <p className="mt-0.5 text-[12px] text-ink-secondary">
                          Sat, 26 Dec · 5:00 PM IST · With Senior Engineer
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex w-fit items-center gap-1 rounded-md border border-accent-border bg-card px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-accent">
                      <VideoOffIcon className="h-3 w-3" />
                      No recording
                    </span>
                  </div>

                  {/* Grounded feedback footer */}
                  <div className="flex items-center justify-between border-t border-line pt-3.5 text-[12px] text-ink-muted">
                    <span>AI suggestions grounded in your own projects</span>
                    <span className="font-mono text-[11px] font-medium text-ink">
                      1 retry rule
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
