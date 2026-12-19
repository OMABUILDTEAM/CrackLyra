import Link from "next/link";
import type { ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "inverse" | "inverseOutline";
type ButtonSize = "sm" | "md" | "lg";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-white hover:bg-[#1e242c] border border-ink shadow-[0_1px_2px_rgba(16,20,24,0.12)]",
  secondary:
    "bg-card text-ink border border-line-strong hover:border-ink/40 hover:bg-stone-soft/60",
  ghost: "bg-transparent text-ink-secondary hover:text-ink hover:bg-stone-soft/70",
  inverse:
    "bg-white text-ink border border-white hover:bg-[#f2f0eb] shadow-[0_1px_2px_rgba(0,0,0,0.2)]",
  inverseOutline:
    "bg-transparent text-white border border-white/20 hover:border-white/45 hover:bg-white/5",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] rounded-lg gap-1.5",
  md: "h-10.5 px-4.5 text-sm rounded-lg gap-2",
  lg: "h-12 px-6 text-[15px] rounded-xl gap-2",
};

const baseClass =
  "inline-flex items-center justify-center font-medium transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent whitespace-nowrap cursor-pointer";

interface LinkButtonProps {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  size = "md",
  className = "",
}: LinkButtonProps) {
  const classes = `${baseClass} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`;

  if (href.startsWith("#")) {
    return (
      <a href={href} className={classes}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
