"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { ApiStatusPill } from "@/components/portal/ApiStatusPill";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { CloseIcon, MenuIcon } from "@/components/ui/Icons";
import { useAuth } from "@/lib/auth/AuthProvider";

export interface PortalNavLink {
  label: string;
  href: string;
  badge?: string;
}

interface PortalShellProps {
  portalLabel: string;
  navLinks: PortalNavLink[];
  children: ReactNode;
}

function isNavLinkActive(pathname: string, href: string): boolean {
  if (
    href === "/student" ||
    href === "/admin" ||
    href === "/interviewer" ||
    href === "/college"
  ) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function PortalNavItems({
  navLinks,
  variant,
  onNavigate,
}: {
  navLinks: PortalNavLink[];
  variant: "desktop" | "mobile";
  onNavigate?: () => void;
}) {
  const pathname = usePathname() || "";

  return (
    <>
      {navLinks.map((item) => {
        const active = isNavLinkActive(pathname, item.href);
        if (variant === "mobile") {
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-[14px] font-medium ${
                active
                  ? "bg-stone-soft text-ink"
                  : "text-ink-secondary hover:bg-canvas hover:text-ink"
              }`}
            >
              <span>{item.label}</span>
              {item.badge ? (
                <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[9px] uppercase text-ink-muted">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-[14px] font-medium transition-colors ${
              active
                ? "bg-card text-ink shadow-[0_1px_2px_rgba(16,20,24,0.06)] ring-1 ring-line-strong/80"
                : "text-ink-secondary hover:bg-stone-soft/75 hover:text-ink"
            }`}
          >
            <span>{item.label}</span>
            {item.badge ? (
              <span className="rounded bg-stone-soft px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-muted">
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </>
  );
}

export function PortalShell({ portalLabel, navLinks, children }: PortalShellProps) {
  const router = useRouter();
  const { user, source, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Temporary testing bar while RoleGuard auth check is commented out */}
      {!user ? (
        <div className="border-b border-[#e5d1a8] bg-[#fefaf1] px-4 py-2 text-[12px] text-[#78350f]">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              Auth guard paused for local testing — switch portals:
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
              <Link href="/" className="hover:underline">Home</Link>
              <Link href="/student" className="hover:underline">Student</Link>
              <Link href="/admin" className="hover:underline">Admin</Link>
              <Link href="/interviewer" className="hover:underline">Interviewer</Link>
              <Link href="/college" className="hover:underline">College</Link>
              <Link href="/login" className="hover:underline">Login</Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink lg:hidden"
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            >
              {mobileOpen ? (
                <CloseIcon className="h-4.5 w-4.5" />
              ) : (
                <MenuIcon className="h-4.5 w-4.5" />
              )}
            </button>
            <BrandLogo />
            <span className="hidden rounded-md border border-line bg-card px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted sm:inline">
              {portalLabel}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {source === "dev_token" ? (
              <span className="hidden rounded-full border border-[#d9c19c] bg-[#fefaf1] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#92400e] sm:inline">
                Local token
              </span>
            ) : null}
            {user ? (
              <div className="hidden text-right sm:block">
                <p className="text-[13px] font-medium leading-tight text-ink">
                  {user.full_name || user.email}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                  {user.role}
                </p>
              </div>
            ) : null}
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="h-9 rounded-lg border border-line-strong bg-card px-3 text-[13px] font-medium text-ink transition-colors hover:bg-stone-soft cursor-pointer"
              >
                Sign out
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-card px-3 text-[13px] font-medium text-ink transition-colors hover:bg-stone-soft"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1360px] lg:grid-cols-[240px_1fr]">
        {/* Desktop sidebar */}
        <aside className="hidden border-r border-line bg-canvas px-4 py-6 lg:block">
          <div className="sticky top-[88px] flex min-h-[calc(100vh-120px)] flex-col justify-between gap-6">
            <nav className="space-y-1" aria-label={`${portalLabel} navigation`}>
              <Suspense fallback={null}>
                <PortalNavItems navLinks={navLinks} variant="desktop" />
              </Suspense>
            </nav>
            <ApiStatusPill compact />
          </div>
        </aside>

        {/* Mobile sidebar drawer */}
        {mobileOpen ? (
          <div className="border-b border-line bg-card px-4 py-4 lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile portal navigation">
              <Suspense fallback={null}>
                <PortalNavItems
                  navLinks={navLinks}
                  variant="mobile"
                  onNavigate={() => setMobileOpen(false)}
                />
              </Suspense>
            </nav>
          </div>
        ) : null}

        {/* Content */}
        <main className="min-w-0 px-4 py-7 sm:px-6 sm:py-9 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
