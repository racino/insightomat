import { CardGrid, CtaBand, Hero, PrimaryCtas, Section } from "@/components/site/sections";
import { USE_CASES } from "@/lib/site";

export const metadata = { title: "Use cases" };

export default function UseCasesPage() {
  return (
    <>
      <Hero
        eyebrow="Use cases"
        title="One platform for every voice that matters"
        text="Customers, users, employees and branch visitors. Insightomat collects their feedback in the right channel and turns it into decisions."
      >
        <PrimaryCtas />
      </Hero>

      <Section eyebrow="Who uses Insightomat" title="Built for real feedback programs">
        <CardGrid items={USE_CASES} />
      </Section>

      <CtaBand title="Launch your first survey in minutes" />
    </>
  );
}
