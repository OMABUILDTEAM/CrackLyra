"use client";

import { EmptyState } from "@/components/portal/FeedbackStates";
import { CalendarIcon } from "@/components/ui/Icons";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function InterviewerDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
          Interviewer Portal
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Welcome, {user?.full_name || "Interviewer"}
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Your role guard is verified via <code className="font-mono">GET /api/v1/me</code>.
        </p>
      </div>

      <EmptyState
        badge="Pending backend merge"
        icon={<CalendarIcon className="h-5 w-5" />}
        title="Availability and session APIs are not merged to dev yet"
        description="Interviewer slot management and assigned bookings exist on origin/feat/phase-3-booking-payments. Live room notes, AI feedback drafts, and report publishing APIs are not yet implemented."
      />
    </div>
  );
}
