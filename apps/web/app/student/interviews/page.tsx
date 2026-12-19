import Link from "next/link";
import { EmptyState } from "@/components/portal/FeedbackStates";
import { CalendarIcon } from "@/components/ui/Icons";

export default function StudentInterviewsPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
          Interviews
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Mock & Live Interviews
        </h1>
        <p className="mt-1.5 max-w-2xl text-[15px] text-ink-secondary">
          Live booking, video room, and feedback report views will connect directly to
          the backend as those APIs merge into <code className="font-mono">dev</code>.
        </p>
      </div>

      <EmptyState
        badge="Pending backend merge"
        icon={<CalendarIcon className="h-5 w-5" />}
        title="Interview scheduling APIs are not on dev yet"
        description="Slot management, bookings, and entitlements are implemented on the unmerged remote branch origin/feat/phase-3-booking-payments. Video rooms (Daily), technical events, and published feedback APIs are not built yet."
        action={
          <Link
            href="/student/resume"
            className="inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white hover:bg-[#1e242c]"
          >
            Prepare your resume meanwhile
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#b45309]">
            Unmerged branch
          </p>
          <p className="mt-2 text-[14px] font-semibold text-ink">Slots & Bookings</p>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Available once <code className="font-mono text-[12px]">phase-3</code> merges.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Not built yet
          </p>
          <p className="mt-2 text-[14px] font-semibold text-ink">AI Mock Interviews</p>
          <p className="mt-1 text-[13px] text-ink-secondary">
            No backend practice-session endpoint exists yet.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-card p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Not built yet
          </p>
          <p className="mt-2 text-[14px] font-semibold text-ink">Live Room & Reports</p>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Recording will stay off in Release 1 per <code className="font-mono">REQ-08</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
