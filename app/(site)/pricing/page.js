import Link from "next/link";
import { Icon } from "@/components/icons";
import { CtaBand, FaqList, Hero, Section } from "@/components/site/sections";
import { FAQ, FEATURE_GROUPS, PROMO } from "@/lib/site";
import { buttonClass } from "@/lib/styles";

export const metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <>
      <Hero
        eyebrow="Pricing"
        title="Free. Every feature. Forever."
        text="No trials, no tiers, no credit card. The whole platform is free in our cloud and free to run on your own servers."
      />

      <Section>
        <div className="mx-auto max-w-3xl rounded-3xl border-2 border-accent bg-card p-8 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-accent">Insightomat</p>
              <p className="mt-2 flex items-end gap-2">
                <span className="text-5xl font-semibold tracking-tight">$0</span>
                <span className="pb-1.5 text-sm text-muted">forever</span>
              </p>
              <p className="mt-2 text-sm text-muted">{PROMO}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link className={buttonClass("primary", "px-4 py-2.5")} href="/register">
                <Icon name="arrow-right" />
                Start free
              </Link>
              <Link className={buttonClass("secondary", "px-4 py-2.5")} href="/contact?topic=self-hosted">
                <Icon name="server" />
                Self-host it
              </Link>
            </div>
          </div>
          <div className="mt-8 grid gap-6 border-t border-line pt-8 sm:grid-cols-2">
            {FEATURE_GROUPS.map((group) => (
              <div key={group.id}>
                <h2 className="text-sm font-semibold">{group.title}</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {group.items.map((item) => (
                    <li key={item.title} className="flex items-center gap-2">
                      <Icon name="check" className="h-4 w-4 text-accent" />
                      {item.title}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section eyebrow="FAQ" title="About free" tone="card">
        <FaqList items={FAQ} />
      </Section>

      <div className="pt-16">
        <CtaBand title="Nothing to pay. Nothing to lose." />
      </div>
    </>
  );
}
