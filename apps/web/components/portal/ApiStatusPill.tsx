"use client";

import { useCallback, useEffect, useState } from "react";
import { getHealth, getReady } from "@/lib/api";

type HealthState =
  | { status: "checking" }
  | { status: "online"; version: string; database: string }
  | { status: "degraded"; version: string; database: string }
  | { status: "offline"; message: string };

export function ApiStatusPill({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<HealthState>({ status: "checking" });

  const probe = useCallback(async () => {
    try {
      const [health, ready] = await Promise.all([
        getHealth(),
        getReady().catch(() => ({
          status: "unavailable",
          checks: { database: "down" },
        })),
      ]);
      const dbUp = ready.checks?.database === "up";
      setState({
        status: dbUp ? "online" : "degraded",
        version: health.version,
        database: ready.checks?.database ?? "unknown",
      });
    } catch (err) {
      setState({
        status: "offline",
        message: err instanceof Error ? err.message : "API unreachable",
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getHealth(),
      getReady().catch(() => ({
        status: "unavailable",
        checks: { database: "down" },
      })),
    ])
      .then(([health, ready]) => {
        if (cancelled) return;
        const dbUp = ready.checks?.database === "up";
        setState({
          status: dbUp ? "online" : "degraded",
          version: health.version,
          database: ready.checks?.database ?? "unknown",
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          status: "offline",
          message: err instanceof Error ? err.message : "API unreachable",
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const dotClass =
    state.status === "online"
      ? "bg-[#047857]"
      : state.status === "degraded"
        ? "bg-[#b45309]"
        : state.status === "offline"
          ? "bg-[#b42318]"
          : "bg-ink-muted animate-pulse";

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void probe()}
        title="Click to re-check /healthz and /readyz"
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-card px-3 py-2 text-left text-[12px] transition-colors hover:bg-stone-soft/70 cursor-pointer"
      >
        <span className="flex items-center gap-2 text-ink-secondary">
          <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
          <span>
            {state.status === "online"
              ? `API v${state.version}`
              : state.status === "degraded"
                ? "DB down"
                : state.status === "offline"
                  ? "API offline"
                  : "Checking API"}
          </span>
        </span>
        <span className="font-mono text-[10px] uppercase text-ink-muted">
          {state.status === "online" ? `db:${state.database}` : "retry"}
        </span>
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-card p-5">
      <div className="flex items-center gap-3">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} />
        <div>
          <p className="text-[14px] font-semibold text-ink">
            Backend health (<code className="font-mono text-[12px]">/healthz</code> &{" "}
            <code className="font-mono text-[12px]">/readyz</code>)
          </p>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            {state.status === "online"
              ? `Online · API v${state.version} · Database: ${state.database}`
              : state.status === "degraded"
                ? `API v${state.version} reachable · Database: ${state.database}`
                : state.status === "offline"
                  ? state.message
                  : "Checking API liveness and database readiness..."}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void probe()}
        className="h-9 rounded-lg border border-line-strong bg-canvas px-3.5 text-[13px] font-medium text-ink transition-colors hover:bg-stone-soft cursor-pointer"
      >
        Re-check
      </button>
    </div>
  );
}
