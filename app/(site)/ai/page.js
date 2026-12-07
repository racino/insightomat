import { CardGrid, CtaBand, Hero, PrimaryCtas, Section } from "@/components/site/sections";
import { AI_FEATURES } from "@/lib/site";
import { cardClass } from "@/lib/styles";

export const metadata = { title: "AI" };

const STEPS = [
  { title: "Describe", text: "Tell the agent what you want to learn, or upload an existing questionnaire." },
  { title: "Collect", text: "AI asks follow-up questions when answers are vague, in text, voice or video." },
  { title: "Understand", text: "Open answers are coded into topics and sentiment as they arrive." },
  { title: "Act", text: "Ask why a score moved and get an answer backed by real quotes." },
];

export default function AiPage() {
  return (
    <>
      <Hero
        eyebrow="AI first"
        title="AI built into every step of Voice of Customer"
        text="Insightomat was designed around AI from day one. It writes surveys, interviews respondents, codes answers and explains results, so your team can spend its time acting on feedback."
      >
        <PrimaryCtas />
      </Hero>

      <Section eyebrow="How it works" title="From question to answer in four steps" tone="card">
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className={cardClass}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">{index + 1}</span>
              <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section eyebrow="Capabilities" title="What the AI does for you">
        <CardGrid items={AI_FEATURES} columns={4} />
      </Section>

      <Section
        eyebrow="Your model, your data"
        title="Bring your own AI provider"
        text="Insightomat works with any OpenAI-compatible API. On self-hosted and single-tenant setups you use your own key, so prompts and answers never pass through us."
        tone="card"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className={cardClass}>
            <h3 className="text-base font-semibold">Same tools everywhere</h3>
            <p className="mt-2 text-sm leading-6 text-muted">The in-app agent, the REST API and the MCP server share one catalog of operations and the same permission checks.</p>
          </div>
          <div className={cardClass}>
            <h3 className="text-base font-semibold">Roles respected</h3>
            <p className="mt-2 text-sm leading-6 text-muted">The agent can only do what the signed-in person can do. Viewers cannot edit, editors cannot manage keys.</p>
          </div>
          <div className={cardClass}>
            <h3 className="text-base font-semibold">Usage you can see</h3>
            <p className="mt-2 text-sm leading-6 text-muted">Daily AI token usage per team is visible in settings, so there are no surprises.</p>
          </div>
        </div>
      </Section>

      <div className="pt-16">
        <CtaBand title="Let AI read every answer for you" />
      </div>
    </>
  );
}
