"use client";

import type { ReactNode } from "react";
import { PortalShell, type PortalNavLink } from "@/components/portal/PortalShell";
import { RoleGuard } from "@/components/portal/RoleGuard";

const ADMIN_LINKS: PortalNavLink[] = [
  { label: "Overview", href: "/admin" },
  { label: "Payments & Recon", href: "/admin/payments" },
  { label: "Issues & Safety", href: "/admin/issues" },
  { label: "Colleges & Seats", href: "/admin/colleges" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard allowedRoles={["admin"]}>
      <PortalShell portalLabel="Admin Portal" navLinks={ADMIN_LINKS}>
        {children}
      </PortalShell>
    </RoleGuard>
  );
}
