import Link from "next/link";
import { Icon } from "@/components/icons";
import { CardGrid, CtaBand, Hero, PrimaryCtas, Section } from "@/components/site/sections";
import { GITHUB_URL, SECURITY_POINTS } from "@/lib/site";
import { buttonClass } from "@/lib/styles";

export const metadata = { title: "Security" };

export default function SecurityPage() {
  return (
    <>
      <Hero
        eyebrow="Security"
        title="Security you can verify, not just trust"
        text="Customer feedback contains names, emails, opinions and complaints. Insightomat protects it by design, and because the code is open source, your security team can check every claim on this page."
      >
        <PrimaryCtas />
      </Hero>

      <Section eyebrow="By design" title="How Insightomat protects your data">
        <CardGrid items={SECURITY_POINTS} columns={4} />
      </Section>

      <Section
        eyebrow="Open source"
        title="Audit the code before you deploy it"
        text="No hidden telemetry, no closed modules. Review the source, run your own scans and deploy the exact version you approved."
        tone="card"
      >
        <div className="flex flex-wrap gap-3">
          <Link className={buttonClass()} href={GITHUB_URL}>
            <Icon name="github" />
            Review the code
          </Link>
          <Link className={buttonClass("secondary")} href="/open-source">
            <Icon name="code" />
            About open source
          </Link>
          <Link className={buttonClass("secondary")} href="/deployment">
            <Icon name="server" />
            Deployment options
          </Link>
        </div>
      </Section>

      <div className="pt-16">
        <CtaBand title="Keep customer data inside your perimeter" contactTopic="single-tenant" />
      </div>
    </>
  );
}
