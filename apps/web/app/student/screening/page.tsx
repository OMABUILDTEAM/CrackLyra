import Link from "next/link";
import { EmptyState } from "@/components/portal/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShieldCheckIcon } from "@/components/ui/Icons";

export default function StudentScreeningPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 2 · Screening"
        title="AI Screening Round"
        description="Structured pre-interview screening with consent, approved role questions, saved answers, and resume support."
        actions={
          <Link
            href="/student/device-check"
            className="inline-flex h-9.5 items-center rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft"
          >
            Run device check
          </Link>
        }
      />

      <EmptyState
        badge="Backend API pending"
        icon={<ShieldCheckIcon className="h-5 w-5" />}
        title="AI Screening session APIs are not built in services/api yet"
        description="Your blueprint defines consent, approved question banks, progress saving, and answer resumption for AI screening. Those endpoints are not implemented in the backend yet, so you can continue directly to Resume & Job Match or Booking a live human interview."
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/student/ats"
              className="inline-flex h-9.5 items-center rounded-lg border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:bg-stone-soft"
            >
              Review ATS match
            </Link>
            <Link
              href="/student/interviews"
              className="inline-flex h-9.5 items-center rounded-lg bg-ink px-4 text-[13px] font-medium text-white hover:bg-[#1e242c]"
            >
              Book live interview
            </Link>
          </div>
        }
      />
    </div>
  );
}
