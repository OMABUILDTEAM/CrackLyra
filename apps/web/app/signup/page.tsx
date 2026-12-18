"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthFormShell } from "@/components/auth/AuthFormShell";
import { ErrorAlert } from "@/components/portal/FeedbackStates";
import { CheckIcon } from "@/components/ui/Icons";
import { useAuth } from "@/lib/auth/AuthProvider";
import { roleHomePath } from "@/lib/format";

export default function SignupPage() {
  const router = useRouter();
  const { supabaseReady, signUpWithPassword } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const result = await signUpWithPassword(email, password, fullName);
      if (result.needsEmailConfirmation) {
        setNeedsConfirmation(true);
        return;
      }
      if (result.profile) {
        router.push(roleHomePath(result.profile.role));
      } else {
        router.push("/student");
      }
    } catch (err) {
      setFormError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFormShell
      title="Create your account"
      description="Get started with your free ATS-friendly resume analysis and grounded improvement suggestions."
      footer={
        <p className="text-ink-secondary">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Log in
          </Link>
        </p>
      }
    >
      <div className="space-y-5">
        {formError ? <ErrorAlert title="Could not create account" error={formError} /> : null}

        {needsConfirmation ? (
          <div className="rounded-2xl border border-accent-border bg-accent-soft p-6">
            <div className="flex items-start gap-3">
              <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div>
                <h2 className="text-[16px] font-semibold text-ink">
                  Check your inbox to confirm your email
                </h2>
                <p className="mt-1.5 text-[14px] leading-[1.6] text-ink-secondary">
                  We sent a confirmation link to{" "}
                  <strong className="font-medium text-ink">{email}</strong>. Once
                  confirmed, sign in to access your portal.
                </p>
                <Link
                  href="/login"
                  className="mt-4 inline-flex h-9 items-center rounded-lg bg-ink px-4 text-[13px] font-medium text-white"
                >
                  Go to login
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <>
            {!supabaseReady ? (
              <div className="rounded-xl border border-[#d9c19c] bg-[#fefaf1] p-4 text-[13px] leading-[1.55] text-[#78350f]">
                <p className="font-medium">Registration requires Supabase Auth keys.</p>
                <p className="mt-1">
                  Configure{" "}
                  <code className="font-mono text-[12px]">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
                  and{" "}
                  <code className="font-mono text-[12px]">
                    NEXT_PUBLIC_SUPABASE_ANON_KEY
                  </code>
                  , or use the{" "}
                  <Link href="/login" className="font-medium underline">
                    local dev-token login
                  </Link>{" "}
                  to explore with seeded accounts.
                </p>
              </div>
            ) : null}

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="space-y-4 rounded-2xl border border-line bg-card p-6"
            >
              <div>
                <label htmlFor="fullName" className="block text-[13px] font-medium text-ink">
                  Full name
                </label>
                <input
                  id="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  disabled={!supabaseReady || submitting}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Priya Sharma"
                  className="mt-1.5 h-10.5 w-full rounded-lg border border-line-strong bg-canvas px-3.5 text-[14px] text-ink outline-none transition focus:border-accent focus:bg-white disabled:opacity-60"
                />
              </div>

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
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={!supabaseReady || submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="mt-1.5 h-10.5 w-full rounded-lg border border-line-strong bg-canvas px-3.5 text-[14px] text-ink outline-none transition focus:border-accent focus:bg-white disabled:opacity-60"
                />
              </div>

              <button
                type="submit"
                disabled={!supabaseReady || submitting}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-ink text-[14px] font-medium text-white transition-colors hover:bg-[#1e242c] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
              >
                {submitting ? "Creating account..." : "Create account"}
              </button>
            </form>
          </>
        )}
      </div>
    </AuthFormShell>
  );
}
