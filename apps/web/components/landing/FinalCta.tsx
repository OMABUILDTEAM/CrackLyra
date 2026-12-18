import { LinkButton } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { ArrowRightIcon } from "@/components/ui/Icons";

export function FinalCta() {
  return (
    <section className="px-4 pb-20 sm:px-6 lg:px-8">
      <Container className="px-0 sm:px-0 lg:px-0">
        <div className="relative overflow-hidden rounded-[24px] border border-ink bg-ink px-7 py-16 text-white sm:px-14 sm:py-20">
          <div
            className="pointer-events-none absolute inset-0 bg-hairline-grid-dark [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]"
            aria-hidden="true"
          />

          <div className="relative flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#66d1c6]">
                Start free
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[42px]">
                Ready for your next interview?
              </h2>
              <p className="mt-4 text-[16px] leading-[1.65] text-[#a1a8b3]">
                Start with your free ATS-friendly resume check, rehearse with AI prompts,
                and step into a live human interview with clear preparation behind you.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <LinkButton href="/signup" variant="inverse" size="lg">
                Get Started
                <ArrowRightIcon className="h-4 w-4" />
              </LinkButton>
              <LinkButton href="#interviews" variant="inverseOutline" size="lg">
                Explore Interviews
              </LinkButton>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
