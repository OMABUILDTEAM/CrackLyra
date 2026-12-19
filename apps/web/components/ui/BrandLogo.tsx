import Link from "next/link";

interface BrandLogoProps {
  tone?: "dark" | "light";
  className?: string;
}

export function BrandLogo({ tone = "dark", className = "" }: BrandLogoProps) {
  const isLight = tone === "light";

  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 text-[18px] font-semibold tracking-[-0.02em] transition-opacity hover:opacity-85 ${
        isLight ? "text-white" : "text-ink"
      } ${className}`}
      aria-label="CrackLyra home"
    >
      <span
        className={`relative flex h-7 w-7 items-center justify-center rounded-lg border ${
          isLight
            ? "border-white/15 bg-white/10 text-[#66d1c6]"
            : "border-accent-border bg-accent-soft text-accent"
        }`}
        aria-hidden="true"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M11.75 4.25A5.25 5.25 0 1 0 11.75 11.75"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="11.75" cy="8" r="1.65" fill="currentColor" />
        </svg>
      </span>
      <span>
        Crack<span className={isLight ? "text-[#66d1c6]" : "text-accent"}>Lyra</span>
      </span>
    </Link>
  );
}
