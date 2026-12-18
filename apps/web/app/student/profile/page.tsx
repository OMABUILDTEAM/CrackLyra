"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth/AuthProvider";
import { env } from "@/lib/env";

export default function StudentProfilePage() {
  const { user, source, refreshProfile } = useAuth();

  if (!user) {
    return (
      <div className="max-w-2xl space-y-6">
        <div className="border-b border-line pb-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
            Account
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
            Profile
          </h1>
          <p className="mt-1.5 text-[15px] text-ink-secondary">
            Auth guard is paused for local testing. Sign in on{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              /login
            </Link>{" "}
            to load your live profile from <code className="font-mono">GET /api/v1/me</code>.
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-card p-6 text-[14px] text-ink-secondary">
          <p>
            API base URL: <code className="font-mono text-[12px] text-ink">{env.apiUrl}</code>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="border-b border-line pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-accent">
          Account
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink">
          Profile
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Loaded directly from <code className="font-mono">GET /api/v1/me</code>.
          Profile editing (<code className="font-mono">PATCH /api/v1/me</code>) is not
          implemented on the backend yet.
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-card p-6">
        <dl className="divide-y divide-line text-[14px]">
          <div className="flex flex-wrap justify-between gap-2 py-3.5 first:pt-0">
            <dt className="text-ink-muted">Full name</dt>
            <dd className="font-medium text-ink">{user.full_name || "Not set"}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3.5">
            <dt className="text-ink-muted">Email</dt>
            <dd className="font-medium text-ink">{user.email}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3.5">
            <dt className="text-ink-muted">Assigned role</dt>
            <dd>
              <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-[12px] font-medium text-accent">
                {user.role}
              </span>
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3.5">
            <dt className="text-ink-muted">User ID</dt>
            <dd className="font-mono text-[12px] text-ink">{user.id}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3.5">
            <dt className="text-ink-muted">College ID</dt>
            <dd className="font-mono text-[12px] text-ink">
              {user.college_id || "Individual student"}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3.5">
            <dt className="text-ink-muted">Auth mode</dt>
            <dd className="font-mono text-[12px] text-ink">
              {source === "dev_token" ? "Local HS256 JWT" : "Supabase Auth"}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 py-3.5 last:pb-0">
            <dt className="text-ink-muted">API base URL</dt>
            <dd className="font-mono text-[12px] text-ink">{env.apiUrl}</dd>
          </div>
        </dl>

        <div className="mt-6 border-t border-line pt-5">
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="h-9.5 rounded-lg border border-line-strong bg-canvas px-4 text-[13px] font-medium text-ink hover:bg-stone-soft cursor-pointer"
          >
            Refresh from API
          </button>
        </div>
      </div>
    </div>
  );
}
