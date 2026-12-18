"use client";

import type { ReactNode } from "react";
import { PortalShell, type PortalNavLink } from "@/components/portal/PortalShell";
import { RoleGuard } from "@/components/portal/RoleGuard";

const COLLEGE_LINKS: PortalNavLink[] = [
  { label: "Cohorts & Seats", href: "/college", badge: "Soon" },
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
