import Link from "next/link";
import { Icon } from "@/components/icons";
import { CardGrid, CtaBand, DeployCards, FaqList, FeatureGroup, Hero, PrimaryCtas, Section, StatRow } from "@/components/site/sections";
import { AI_FEATURES, CLAIM, DEPLOY_OPTIONS, FEATURE_GROUPS, GITHUB_URL, PILLARS, STATS } from "@/lib/site";
import { buttonClass } from "@/lib/styles";

export const metadata = { title: { absolute: `Insightomat · ${CLAIM}` } };

export default function HomePage() {
  return (
    <>
      <Hero
        eyebrow="Open source · Self-hosted · Free forever"
        title={<>The <span className="text-accent">AI-first</span> Voice of Customer platform</>}
        text="Build surveys with AI, collect feedback by link, widget, email, voice and video, and let AI turn every answer into topics, sentiment and clear reasons why. Open source, secure, and deployable on your own servers."
      >
        <PrimaryCtas />
        <Link className={buttonClass("ghost", "px-4 py-2.5")} href={GITHUB_URL}>
          <Icon name="github" />
          View on GitHub
        </Link>
      </Hero>

      <Section>
        <StatRow stats={STATS} />
      </Section>

      <Section
        eyebrow="Why Insightomat"
        title="Listen to customers without giving away their data"
        text="Feedback is some of the most sensitive data a company owns. Insightomat lets you keep it where it belongs."
        tone="card"
      >
        <CardGrid items={PILLARS} />
      </Section>

      <Section
        eyebrow="AI first"
        title="AI that does the work of a research team"
        text="AI is built into every step: writing the survey, asking follow-up questions, coding open answers and explaining what changed."
      >
        <CardGrid items={AI_FEATURES.slice(0, 6)} />
        <div className="mt-6">
          <Link className={buttonClass("secondary")} href="/ai">
            <Icon name="sparkles" />
            Explore AI features
          </Link>
        </div>
      </Section>

      <Section
        eyebrow="Everything included"
        title="One platform from first question to final decision"
        text="No add-ons, no premium tiers. Every feature below is free for every team."
        tone="card"
      >
        <div className="space-y-12">
          {FEATURE_GROUPS.slice(0, 3).map((group) => (
            <FeatureGroup key={group.id} group={group} limit={4} />
          ))}
        </div>
        <div className="mt-10">
          <Link className={buttonClass("secondary")} href="/features">
            <Icon name="arrow-right" />
            See all features
          </Link>
        </div>
      </Section>

      <Section
        eyebrow="Deploy anywhere"
        title="Our cloud, your servers or your database"
        text="Start in our cloud today and move on-premise whenever you need to. Same code, same features."
      >
        <DeployCards options={DEPLOY_OPTIONS} />
      </Section>

      <Section eyebrow="FAQ" title="Questions we hear often" tone="card">
        <FaqList />
      </Section>

      <div className="pt-16">
        <CtaBand />
      </div>
    </>
  );
}
