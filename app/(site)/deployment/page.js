import { CardGrid, CtaBand, DeployCards, Hero, PrimaryCtas, Section } from "@/components/site/sections";
import { DEPLOY_OPTIONS, REQUIREMENTS } from "@/lib/site";

export const metadata = { title: "Deployment" };

const COMPARISON = [
  { label: "Every feature included", values: [true, true, true, true] },
  { label: "Free forever", values: [true, true, true, true] },
  { label: "Data stays in your network", values: [false, true, true, true] },
  { label: "Dedicated instance", values: [false, true, true, true] },
  { label: "Your own database", values: [false, true, false, true] },
  { label: "Your own AI key", values: [false, true, true, true] },
  { label: "Managed updates", values: [true, false, true, false] },
];

function Mark({ on }) {
  return on ? <span className="font-semibold text-accent">Yes</span> : <span className="text-muted">No</span>;
}

export default function DeploymentPage() {
  return (
    <>
      <Hero
        eyebrow="Deployment"
        title="Run Insightomat wherever your data has to live"
        text="Start in our cloud, move to your own servers, isolate a single tenant or plug in your existing database. Same platform, same features, no price tag."
      >
        <PrimaryCtas />
      </Hero>

      <Section eyebrow="Options" title="Four ways to deploy">
        <DeployCards options={DEPLOY_OPTIONS} />
      </Section>

      <Section eyebrow="Compare" title="Which option fits you" tone="card">
        <div className="overflow-auto rounded-2xl border border-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-paper">
              <tr>
                <th className="px-4 py-3 font-semibold" />
                {DEPLOY_OPTIONS.map((option) => (
                  <th key={option.id} className="px-4 py-3 font-semibold">{option.title}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {COMPARISON.map((row) => (
                <tr key={row.label}>
                  <td className="px-4 py-3 font-medium">{row.label}</td>
                  {row.values.map((on, index) => (
                    <td key={DEPLOY_OPTIONS[index].id} className="px-4 py-3"><Mark on={on} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        eyebrow="Requirements"
        title="What you need to self-host"
        text="A standard Node.js app and a MongoDB database. Everything else is optional."
      >
        <CardGrid items={REQUIREMENTS} />
      </Section>

      <CtaBand title="Plan your on-premise rollout with us" />
    </>
  );
}
