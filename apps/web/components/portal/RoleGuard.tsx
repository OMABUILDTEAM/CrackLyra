"use client";

import type { ReactNode } from "react";
import type { Role } from "@/lib/api";

/*
 * TEMPORARILY BYPASSED FOR LOCAL PLATFORM TESTING.
 * To re-enable real role-based auth guards, uncomment the imports and
 * original implementation below and remove the bypass return.
 *
 * import Link from "next/link";
 * import { useRouter } from "next/navigation";
 * import { useEffect } from "react";
 * import { useAuth } from "@/lib/auth/AuthProvider";
 * import { roleHomePath } from "@/lib/format";
 * import { ErrorAlert, LoadingPanel } from "@/components/portal/FeedbackStates";
 * import { Container } from "@/components/ui/Container";
 */

interface RoleGuardProps {
  allowedRoles: Role[];
  children: ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  void allowedRoles;
  return <>{children}</>;

  /*
  const { status, user, error, signOut, refreshProfile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [router, status]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="min-h-screen bg-canvas py-14">
        <Container className="max-w-3xl">
          <LoadingPanel label="Checking session" />
        </Container>
      </div>
    );
  }

  if (status === "profile_missing") {
    return (
      <div className="min-h-screen bg-canvas py-16">
        <Container className="max-w-xl">
          <div className="rounded-2xl border border-line bg-card p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#b45309]">
              Profile missing (403)
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-ink">
              Your account is signed in, but has no CrackLyra profile yet.
            </h1>
            <p className="mt-3 text-[14px] leading-[1.6] text-ink-secondary">
              Access roles are loaded strictly from the backend database. Ask an
              administrator to provision your profile row, or retry once it has been
              created.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void refreshProfile()}
                className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-[#1e242c] cursor-pointer"
              >
                Retry check
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="h-10 rounded-lg border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-stone-soft cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  if (status === "error" || !user) {
    return (
      <div className="min-h-screen bg-canvas py-16">
        <Container className="max-w-xl space-y-4">
          <ErrorAlert
            title="Could not verify your session"
            error={error}
            onRetry={() => void refreshProfile()}
          />
          <button
            type="button"
            onClick={() => void signOut()}
            className="text-sm font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline cursor-pointer"
          >
            Sign out and return to login
          </button>
        </Container>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    const home = roleHomePath(user.role);
    return (
      <div className="min-h-screen bg-canvas py-16">
        <Container className="max-w-xl">
          <div className="rounded-2xl border border-line bg-card p-8">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#b42318]">
              Forbidden (403)
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-ink">
              You do not have access to this portal.
            </h1>
            <p className="mt-3 text-[14px] leading-[1.6] text-ink-secondary">
              You are signed in as{" "}
              <strong className="font-medium text-ink">{user.email}</strong> with role{" "}
              <span className="rounded bg-stone-soft px-1.5 py-0.5 font-mono text-[12px] text-ink">
                {user.role}
              </span>
              .
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={home}
                className="inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white transition-colors hover:bg-[#1e242c]"
              >
                Go to my portal
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="h-10 rounded-lg border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-stone-soft cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  return <>{children}</>;
  */
}
