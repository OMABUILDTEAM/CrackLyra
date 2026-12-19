interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  tone?: "dark" | "light";
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = "left",
  tone = "dark",
  className = "",
}: SectionHeaderProps) {
  const isCenter = align === "center";
  const isLight = tone === "light";

  return (
    <div
      className={`${isCenter ? "mx-auto max-w-2xl text-center" : "max-w-2xl"} ${className}`}
    >
      <p
        className={`font-mono text-[11px] font-medium uppercase tracking-[0.16em] ${
          isLight ? "text-[#66d1c6]" : "text-accent"
        }`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-3 text-3xl font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[40px] ${
          isLight ? "text-white" : "text-ink"
        }`}
      >
        {title}
      </h2>
      {description ? (
        <p
          className={`mt-4 text-[16px] leading-[1.65] sm:text-[17px] ${
            isLight ? "text-[#a1a8b3]" : "text-ink-secondary"
          }`}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}
