import Link from "next/link";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Container } from "@/components/ui/Container";

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-canvas py-16">
      <Container className="max-w-lg">
        <BrandLogo />
        <div className="mt-10 rounded-2xl border border-line bg-card p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#b42318]">
            Access denied (403)
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-ink">
            You don’t have permission to view this page.
          </h1>
          <p className="mt-3 text-[14px] leading-[1.6] text-ink-secondary">
            Role access is enforced by the CrackLyra API and database. Return to the
            home page or sign in with an account that has the required role.
          </p>
          <div className="mt-6 flex gap-3">
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white hover:bg-[#1e242c]"
            >
              Sign in
            </Link>
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-lg border border-line-strong bg-card px-4 text-sm font-medium text-ink hover:bg-stone-soft"
            >
              Home
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
