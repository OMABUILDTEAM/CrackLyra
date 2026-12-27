"use client";

import type { ReactNode } from "react";
import { PortalShell, type PortalNavLink } from "@/components/portal/PortalShell";
import { RoleGuard } from "@/components/portal/RoleGuard";

const INTERVIEWER_LINKS: PortalNavLink[] = [
  { label: "Dashboard", href: "/interviewer" },
  { label: "Availability", href: "/interviewer/availability" },
  { label: "Review Queue", href: "/interviewer/reviews" },
];

export default function InterviewerLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={["interviewer"]}>
      <PortalShell portalLabel="Interviewer Portal" navLinks={INTERVIEWER_LINKS}>
        {children}
      </PortalShell>
    </RoleGuard>
  );
}
