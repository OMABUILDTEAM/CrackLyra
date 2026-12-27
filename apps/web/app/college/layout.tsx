"use client";

import type { ReactNode } from "react";
import { PortalShell, type PortalNavLink } from "@/components/portal/PortalShell";
import { RoleGuard } from "@/components/portal/RoleGuard";

const COLLEGE_LINKS: PortalNavLink[] = [
  { label: "Dashboard", href: "/college" },
  { label: "Cohorts & Invites", href: "/college/cohorts" },
];

export default function CollegeLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={["college"]}>
      <PortalShell portalLabel="College Portal" navLinks={COLLEGE_LINKS}>
        {children}
      </PortalShell>
    </RoleGuard>
  );
}
