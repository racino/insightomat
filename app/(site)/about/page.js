import Link from "next/link";
import { Icon } from "@/components/icons";
import { CardGrid, CtaBand, Hero, Section, StatRow } from "@/components/site/sections";
import { COMPANY } from "@/lib/site";
import { buttonClass, cardClass } from "@/lib/styles";

export const metadata = { title: "About us" };

const STATS = [
  { value: "200+", label: "businesses trust CustomerHero" },
  { value: "VoC", label: "programs designed and run" },
  { value: "$0", label: "for Insightomat, forever" },
  { value: "100%", label: "open source" },
];

const STEPS = [
  {
    icon: "search",
    title: "Understand your business",
    text: "We map the key customer and employee touchpoints, review your current feedback processes and find the gaps that make a real difference.",
  },
  {
    icon: "logic",
    title: "Build an action-driven VoC framework",
    text: "More than generic surveys: a structured feedback system that helps teams respond faster and fix problems before they snowball.",
  },
  {
    icon: "trend",
    title: "Drive continuous improvement",
    text: "Data without action is just noise. We help you track progress, measure impact and turn every insight into lasting change.",
  },
];

const WHY = [
  { icon: "github", title: "Open source", text: "We publish the whole platform so anyone can read, audit and improve it.", href: "/open-source" },
  { icon: "server", title: "Runs where you need it", text: "Use our cloud or deploy on your own servers, single tenant or on your own database.", href: "/deployment" },
  { icon: "sparkles", title: "AI first", text: "Years of running VoC programs taught us where AI saves the most time. We built it in from day one.", href: "/ai" },
];

export default function AboutPage() {
  return (
    <>
      <Hero
        eyebrow="About us"
        title={<>We are <span className="text-accent">CustomerHero.com</span></>}
        text="CustomerHero is a Software with a Service solution for building effective Voice of Customer programs, trusted by more than 200 businesses. Insightomat is our open-source, AI-first platform that puts everything we have learned into the hands of every team, for free."
      >
        <a className={buttonClass("primary", "px-4 py-2.5")} href={COMPANY.url} target="_blank" rel="noopener">
          <Icon name="external" />
          Visit {COMPANY.name}
        </a>
        <Link className={buttonClass("secondary", "px-4 py-2.5")} href="/contact?topic=other">
          <Icon name="chat" />
          Talk to us
        </Link>
      </Hero>

      <Section>
        <StatRow stats={STATS} />
      </Section>

      <Section
        eyebrow="Our mission"
        title="Great customer experience should not depend on budget"
        text="Many companies want to improve customer experience and build loyalty, but the tools are often out of reach. CustomerHero was created to change that with fair pricing, good quality and only the tools that truly matter. Insightomat takes the next step: open source and free, forever."
        tone="card"
      >
        <p className="max-w-2xl text-sm leading-6 text-muted">
          Post-sale care is the foundation of our company. When you work with CustomerHero, we implement the VoC program together with you, not just hand over a login.
        </p>
      </Section>

      <Section eyebrow="How we work" title="Three steps from feedback to results">
        <CardGrid items={STEPS} />
      </Section>

      <Section eyebrow="Why Insightomat" title="Why we built an open-source platform" tone="card">
        <CardGrid items={WHY} />
      </Section>

      <Section eyebrow="Customers" title="What our customers say">
        <figure className={`${cardClass} max-w-3xl`}>
          <blockquote className="text-lg leading-8">
            “We appreciate the customer support team’s high quality, reaction time, and patience. CustomerHero helps us in many feedback-related use cases, and we see more users and departments actively using it for their purposes.”
          </blockquote>
          <figcaption className="mt-4 text-sm text-muted">
            <span className="font-semibold text-ink">Krzysztof Gabruk</span>, Customer Experience Chapter Leader, Santander Bank Polska
          </figcaption>
        </figure>
      </Section>

      <CtaBand title="Build your Voice of Customer program with us" contactTopic="other" />
    </>
  );
}
