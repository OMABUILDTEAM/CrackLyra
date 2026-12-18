"use client";

import { EmptyState } from "@/components/portal/FeedbackStates";
import { ShieldCheckIcon } from "@/components/ui/Icons";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function CollegeDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
          College Coordinator Portal
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Welcome, {user?.full_name || "Coordinator"}
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Scoped to college ID:{" "}
          <code className="font-mono text-[13px]">{user?.college_id || "unassigned"}</code>
        </p>
      </div>

      <EmptyState
        badge="Backend API not built yet"
        icon={<ShieldCheckIcon className="h-5 w-5" />}
        title="Cohort, invite, and sponsored seat endpoints are not implemented yet"
        description="The database schema includes colleges, cohorts, and seats (migration 0005), and FastAPI includes require_college_scope for tenant isolation. Once the college routes ship, cohort invitations, seat usage, and aggregate progress will render here."
      />
    </div>
  );
}
