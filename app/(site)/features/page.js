import Link from "next/link";
import { CtaBand, FeatureGroup, Hero, PrimaryCtas, Section } from "@/components/site/sections";
import { FEATURE_GROUPS } from "@/lib/site";

export const metadata = { title: "Features" };

export default function FeaturesPage() {
  return (
    <>
      <Hero
        eyebrow="Features"
        title="Everything you need to hear the voice of your customer"
        text="Build, collect, analyze, collaborate and integrate. Every feature is included for every team, free forever."
      >
        <PrimaryCtas />
      </Hero>

      <nav className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-auto px-4 py-2 md:px-8">
          {FEATURE_GROUPS.map((group) => (
            <Link key={group.id} href={`#${group.id}`} className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-paper hover:text-ink">
              {group.title}
            </Link>
          ))}
        </div>
      </nav>

      <Section>
        <div className="space-y-16">
          {FEATURE_GROUPS.map((group) => (
            <FeatureGroup key={group.id} group={group} />
          ))}
        </div>
      </Section>

      <CtaBand title="All of this, for $0. Forever." />
    </>
  );
}
