import { Container } from "@/components/ui/Container";
import { CheckIcon } from "@/components/ui/Icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { AUDIENCE_CARDS, WORKFLOW_STEPS } from "@/lib/landing-data";

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-20 sm:py-28">
      <Container>
        <SectionHeader
          eyebrow="How CrackLyra works"
          title="From raw resume to confident live interview."
          description="Three clear stages designed around honest feedback, privacy-first sessions, and steady improvement."
        />

        {/* Steps */}
        <div className="mt-12 grid gap-8 border-t border-line pt-10 md:grid-cols-3 md:gap-10">
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.number} className="flex flex-col justify-between">
              <div>
                <span className="font-mono text-[12px] font-medium tracking-[0.12em] text-accent">
                  STEP {step.number}
                </span>
                <h3 className="mt-3 text-[20px] font-semibold tracking-[-0.02em] text-ink">
                  {step.title}
                </h3>
                <p className="mt-3 text-[15px] leading-[1.65] text-ink-secondary">
                  {step.description}
                </p>
              </div>
              <p className="mt-5 border-t border-line pt-4 text-[12px] leading-[1.5] text-ink-muted">
                {step.meta}
              </p>
            </div>
          ))}
        </div>

        {/* Audience strip */}
        <div className="mt-20 border-t border-line pt-16">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            One platform · Three perspectives
          </p>
          <div className="mt-7 grid gap-5 lg:grid-cols-3">
            {AUDIENCE_CARDS.map((card) => (
              <article
                key={card.label}
                className="flex flex-col rounded-[18px] border border-line bg-card p-6 sm:p-7"
              >
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent">
                  {card.label}
                </span>
                <h3 className="mt-2.5 text-[19px] font-semibold tracking-[-0.015em] text-ink">
                  {card.title}
                </h3>
                <p className="mt-2.5 text-[14px] leading-[1.6] text-ink-secondary">
                  {card.description}
                </p>
                <ul className="mt-6 space-y-2.5 border-t border-line pt-5 text-[13px] text-ink-secondary">
                  {card.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
