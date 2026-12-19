import type { ReactNode } from "react";
import { AlertDotIcon } from "@/components/ui/Icons";
import { isApiError } from "@/lib/api";

export function ErrorAlert({
  error,
  title = "Unable to complete request",
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";
  const requestId = isApiError(error) ? error.requestId : null;
  const code = isApiError(error) ? error.code : null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-[#e7c5bd] bg-[#fdf5f3] p-4 text-[#7c2d12]"
    >
      <div className="flex items-start gap-3">
        <AlertDotIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#b42318]" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[#7a271a]">{title}</p>
          <p className="mt-1 text-[13px] leading-[1.55] text-[#912018]">{message}</p>
          {code || requestId ? (
            <p className="mt-2 font-mono text-[11px] text-[#b42318]/80">
              {code ? `code: ${code}` : null}
              {code && requestId ? " · " : null}
              {requestId ? `request_id: ${requestId}` : null}
            </p>
          ) : null}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-lg border border-[#e7c5bd] bg-white px-3 py-1.5 text-[12px] font-medium text-[#7a271a] transition-colors hover:bg-[#fdf2f0] cursor-pointer"
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  badge,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  badge?: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-card px-6 py-12 text-center">
      {badge ? (
        <span className="mb-4 inline-flex rounded-full border border-line bg-canvas px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
          {badge}
        </span>
      ) : null}
      {icon ? (
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-canvas text-ink-secondary">
          {icon}
        </div>
      ) : null}
      <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-[14px] leading-[1.6] text-ink-secondary">
        {description}
      </p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function LoadingPanel({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6 sm:p-8" aria-busy="true">
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
        {label}
      </p>
      <div className="mt-5 space-y-3 animate-pulse">
        <div className="h-5 w-1/3 rounded-md bg-stone-soft" />
        <div className="h-4 w-2/3 rounded-md bg-stone-soft" />
        <div className="grid gap-3 pt-2 sm:grid-cols-3">
          <div className="h-20 rounded-xl bg-stone-soft" />
          <div className="h-20 rounded-xl bg-stone-soft" />
          <div className="h-20 rounded-xl bg-stone-soft" />
        </div>
      </div>
    </div>
  );
}
