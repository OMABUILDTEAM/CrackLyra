import type { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "accent" | "warn" | "danger";
}

const toneClasses = {
  default: "text-ink",
  accent: "text-accent",
  warn: "text-[#b45309]",
  danger: "text-[#b42318]",
};

export function StatCard({ label, value, hint, tone = "default" }: StatCardProps) {
  return (
    <div className="rounded-xl border border-line bg-card p-5 transition-colors hover:border-line-strong">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
        {label}
      </p>
      <div
        className={`mt-2 font-mono text-[26px] font-semibold leading-none tabular-nums ${toneClasses[tone]}`}
      >
        {value}
      </div>
      {hint ? <p className="mt-2 text-[12px] text-ink-secondary">{hint}</p> : null}
    </div>
  );
}
