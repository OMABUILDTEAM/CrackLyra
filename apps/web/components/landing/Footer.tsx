import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Container } from "@/components/ui/Container";

export function Footer() {
  return (
    <footer className="border-t border-line bg-canvas">
      <Container className="py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <BrandLogo />
            <p className="mt-4 max-w-sm text-[14px] leading-[1.65] text-ink-secondary">
              AI-powered career preparation combining honest ATS resume analysis,
              structured practice, and live human interviews.
            </p>
          </div>

          <div className="lg:col-span-2">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Product
            </p>
            <ul className="mt-4 space-y-2.5 text-[14px] text-ink-secondary">
              <li>
                <a href="#resume" className="transition-colors hover:text-ink">
                  Resume Intelligence
                </a>
              </li>
              <li>
                <a href="#interviews" className="transition-colors hover:text-ink">
                  AI Mock Interviews
                </a>
              </li>
              <li>
                <a href="#real-interviewers" className="transition-colors hover:text-ink">
                  Real Interviewers
                </a>
              </li>
              <li>
                <a href="#dashboard" className="transition-colors hover:text-ink">
                  Dashboard
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Platform
            </p>
            <ul className="mt-4 space-y-2.5 text-[14px] text-ink-secondary">
              <li>
                <a href="#how-it-works" className="transition-colors hover:text-ink">
                  How it works
                </a>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-ink">
                  Log in
                </Link>
              </li>
              <li>
                <Link href="/signup" className="transition-colors hover:text-ink">
                  Get Started
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
              Principles
            </p>
            <ul className="mt-4 space-y-2.5 text-[13px] leading-[1.5] text-ink-secondary">
              <li>Resume scores labeled as estimates</li>
              <li>Video recording off in Release 1</li>
              <li>Live sessions scheduled in IST</li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[13px] text-ink-muted sm:flex-row sm:items-center">
          <p>© 2026 CrackLyra. All rights reserved.</p>
          <p>Built for students, colleges, and interviewers.</p>
        </div>
      </Container>
    </footer>
  );
}
