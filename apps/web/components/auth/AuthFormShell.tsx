import type { ReactNode } from "react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { CheckIcon } from "@/components/ui/Icons";

interface AuthFormShellProps {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthFormShell({
  title,
  description,
  children,
  footer,
}: AuthFormShellProps) {
  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-12">
      {/* Left editorial panel */}
      <div className="hidden flex-col justify-between bg-ink p-12 text-white lg:col-span-5 lg:flex">
        <BrandLogo tone="light" />

        <div className="max-w-sm">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#66d1c6]">
            CrackLyra Platform
          </p>
          <h2 className="mt-4 text-3xl font-semibold leading-[1.15] tracking-[-0.03em]">
            Honest preparation from resume to live interview.
          </h2>
          <ul className="mt-8 space-y-3.5 text-[14px] text-[#c7cdd6]">
            <li className="flex items-start gap-2.5">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#66d1c6]" />
              <span>1 free ATS-friendly PDF export for every student.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#66d1c6]" />
              <span>Grounded AI suggestions validated against your own text.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#66d1c6]" />
              <span>Role-based portals secured by FastAPI and Postgres profiles.</span>
            </li>
          </ul>
        </div>

        <p className="text-[12px] text-[#8d96a3]">© 2026 CrackLyra</p>
      </div>

      {/* Right form column */}
      <div className="flex min-h-screen flex-col justify-between px-5 py-8 sm:px-8 lg:col-span-7 lg:px-14">
        <div className="lg:hidden">
          <BrandLogo />
        </div>

        <div className="mx-auto w-full max-w-[440px] py-10">
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-ink sm:text-[32px]">
            {title}
          </h1>
          <p className="mt-2 text-[15px] leading-[1.6] text-ink-secondary">
            {description}
          </p>

          <div className="mt-8">{children}</div>
          {footer ? <div className="mt-6 text-center text-[14px]">{footer}</div> : null}
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
