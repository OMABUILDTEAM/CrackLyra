"use client";

import type { ReactNode } from "react";
import { PortalShell, type PortalNavLink } from "@/components/portal/PortalShell";
import { RoleGuard } from "@/components/portal/RoleGuard";

const STUDENT_LINKS: PortalNavLink[] = [
  { label: "Dashboard", href: "/student" },
  { label: "Resumes", href: "/student/resume" },
  { label: "ATS Review", href: "/student/ats" },
  { label: "Interviews", href: "/student/interviews", badge: "Soon" },
  { label: "Billing", href: "/student/billing" },
  { label: "Profile", href: "/student/profile" },
];

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={["student"]}>
      <PortalShell portalLabel="Student Portal" navLinks={STUDENT_LINKS}>
        {children}
      </PortalShell>
    </RoleGuard>
  );
}
