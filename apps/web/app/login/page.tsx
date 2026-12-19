"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { ErrorAlert } from "@/components/portal/FeedbackStates";
import { useAuth } from "@/lib/auth/AuthProvider";
import { env } from "@/lib/env";
import { roleHomePath } from "@/lib/format";

export default function LoginPage() {
  const router = useRouter();
  const {
    status,
    user,
    supabaseReady,
    devTokenAllowed,
    signInWithPassword,
    signInWithDevToken,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [devToken, setDevToken] = useState("");
  const [showDevToken, setShowDevToken] = useState(!supabaseReady);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);

  useEffect(() => {
    if (status === "authenticated" && user) {
      router.replace(roleHomePath(user.role));
    }
  }, [router, status, user]);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const profile = await signInWithPassword(email, password);
      router.push(roleHomePath(profile.role));
    } catch (err) {
      setFormError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevTokenSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const profile = await signInWithDevToken(devToken);
      router.push(roleHomePath(profile.role));
    } catch (err) {
      setFormError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFormShell
      title="Welcome back"
      description="Sign in to access your CrackLyra workspace. You will be routed to your assigned portal automatically."
      footer={
        <p className="text-ink-secondary">
          New to CrackLyra?{" "}
          <Link href="/signup" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <div className="space-y-5">
        {formError ? <ErrorAlert title="Sign-in failed" error={formError} /> : null}

        {!supabaseReady ? (
          <div className="rounded-xl border border-[#d9c19c] bg-[#fefaf1] p-4 text-[13px] leading-[1.55] text-[#78350f]">
            <p className="font-medium">Supabase Auth keys are not configured yet.</p>
            <p className="mt-1">
              Set <code className="font-mono text-[12px]">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
              and{" "}
              <code className="font-mono text-[12px]">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>{" "}
              in <code className="font-mono text-[12px]">apps/web/.env.local</code>, or
              sign in below using a local HS256 dev token from{" "}
              <code className="font-mono text-[12px]">dev_db.py init</code>.
            </p>
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handlePasswordSubmit(e)}
          className="space-y-4 rounded-2xl border border-line bg-card p-6"
        >
          <div>
            <label htmlFor="email" className="block text-[13px] font-medium text-ink">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              disabled={!supabaseReady || submitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya@college.edu"
              className="mt-1.5 h-10.5 w-full rounded-lg border border-line-strong bg-canvas px-3.5 text-[14px] text-ink outline-none transition focus:border-accent focus:bg-white disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-[13px] font-medium text-ink">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={!supabaseReady || submitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 h-10.5 w-full rounded-lg border border-line-strong bg-canvas px-3.5 text-[14px] text-ink outline-none transition focus:border-accent focus:bg-white disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={!supabaseReady || submitting}
            className="flex h-11 w-full items-center justify-center rounded-lg bg-ink text-[14px] font-medium text-white transition-colors hover:bg-[#1e242c] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        {devTokenAllowed ? (
          <div className="rounded-2xl border border-line bg-card">
            <button
              type="button"
              onClick={() => setShowDevToken((prev) => !prev)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left text-[13px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
            >
              <span>Local development JWT sign-in</span>
              <span className="font-mono text-[11px] uppercase text-ink-muted">
                {showDevToken ? "Hide" : "Show"}
              </span>
            </button>

            {showDevToken ? (
              <form
                onSubmit={(e) => void handleDevTokenSubmit(e)}
                className="space-y-3 border-t border-line px-5 py-4"
              >
                <p className="text-[12px] leading-[1.5] text-ink-muted">
                  Validates against{" "}
                  <code className="font-mono text-[11px]">{env.apiUrl}/api/v1/me</code>.
                  Never enable this mode in production.
                </p>
                <textarea
                  rows={3}
                  required
                  value={devToken}
                  onChange={(e) => setDevToken(e.target.value)}
                  placeholder="Paste HS256 JWT token minted by scripts/dev_db.py init"
                  className="w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-accent focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={submitting || !devToken.trim()}
                  className="flex h-10 w-full items-center justify-center rounded-lg border border-line-strong bg-canvas text-[13px] font-medium text-ink transition-colors hover:bg-stone-soft disabled:opacity-55 cursor-pointer"
                >
                  {submitting ? "Verifying token..." : "Sign in with dev token"}
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
      </div>
    </AuthFormShell>
  );
}
