import { Container } from "@/components/ui/Container";
import { ArrowUpRightIcon } from "@/components/ui/Icons";
import { FEATURE_PILLARS } from "@/lib/landing-data";

export function FeatureOverview() {
  return (
    <section className="border-b border-line bg-card" aria-label="Platform capabilities">
      <Container>
        <div className="grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          {FEATURE_PILLARS.map((pillar, index) => (
            <a
              key={pillar.number}
              href={pillar.href}
              className={`group flex flex-col justify-between p-6 transition-colors hover:bg-canvas lg:p-7 ${
                index >= 2 ? "sm:border-t sm:border-line lg:border-t-0" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-ink-muted">
                    {pillar.number}
                  </span>
                  <ArrowUpRightIcon className="h-4 w-4 text-ink-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                </div>
                <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-ink">
                  {pillar.title}
                </h2>
                <p className="mt-2 text-[14px] leading-[1.55] text-ink-secondary">
                  {pillar.summary}
                </p>
              </div>
            </a>
          ))}
        </div>
      </Container>
    </section>
  );
}
