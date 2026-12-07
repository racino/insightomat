import { Icon } from "@/components/icons";
import { ContactForm } from "@/components/site/ContactForm";
import { Hero, Section } from "@/components/site/sections";
import { turnstileSiteKey } from "@/lib/inviteGate";
import { contactTopic } from "@/lib/site";
import { cardClass } from "@/lib/styles";

export const metadata = { title: "Contact" };

const POINTS = [
  { icon: "server", text: "Self-hosting and on-premise setups" },
  { icon: "building", text: "Single-tenant instances" },
  { icon: "database", text: "Running on your own database" },
  { icon: "sparkles", text: "Higher AI and email limits in the cloud" },
];

export default async function ContactPage({ searchParams }) {
  const params = await searchParams;
  const topic = contactTopic(typeof params.topic === "string" ? params.topic : "")?.id || "self-hosted";
  return (
    <>
      <Hero
        eyebrow="Contact"
        title="Talk to the team behind Insightomat"
        text="Planning a self-hosted rollout, a single-tenant instance or a migration from another tool? Tell us what you need and we will get back to you shortly."
      />
      <Section>
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <div className={cardClass}>
            <ContactForm topic={topic} captchaSiteKey={turnstileSiteKey()} />
          </div>
          <aside className={cardClass}>
            <h2 className="text-base font-semibold">We can help with</h2>
            <ul className="mt-4 space-y-3 text-sm">
              {POINTS.map((point) => (
                <li key={point.text} className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent-dark">
                    <Icon name={point.icon} />
                  </span>
                  {point.text}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm leading-6 text-muted">Everything stays free. We are here to help you get the most out of it.</p>
          </aside>
        </div>
      </Section>
    </>
  );
}
