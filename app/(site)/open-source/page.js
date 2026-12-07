import Link from "next/link";
import { Icon } from "@/components/icons";
import { CardGrid, CtaBand, Hero, Section } from "@/components/site/sections";
import { GITHUB_URL } from "@/lib/site";
import { buttonClass, cardClass } from "@/lib/styles";

export const metadata = { title: "Open source" };

const REASONS = [
  { icon: "eye", title: "Transparent", text: "Every feature, permission check and AI prompt is in the repository for anyone to read." },
  { icon: "shield", title: "Auditable", text: "Run your own security review and dependency scans before you deploy." },
  { icon: "share", title: "No lock-in", text: "Fork it, extend it, host it anywhere. Your feedback program never depends on one vendor." },
];

const STACK = [
  { title: "Next.js and React", text: "One app for the panel, public surveys and the API." },
  { title: "MongoDB", text: "Surveys, responses and teams in a single document database." },
  { title: "S3-compatible storage", text: "Recordings and files in S3 or Cloudflare R2." },
  { title: "OpenAI-compatible AI", text: "Any provider that speaks the OpenAI API." },
  { title: "Model Context Protocol", text: "A built-in MCP server for AI assistants." },
  { title: "Tailwind CSS", text: "A small, consistent design system." },
];

const SETUP = `git clone ${GITHUB_URL}.git
cd nowa_webankieta
cp .env.example .env.local   # MONGODB_URI, AUTH_SECRET, APP_URL
npm install
npm run build && npm start`;

export default function OpenSourcePage() {
  return (
    <>
      <Hero
        eyebrow="Open source"
        title="Voice of Customer you can read, run and own"
        text="Insightomat is open source. The same code runs our cloud and your servers, so you always know exactly what happens to your customers' feedback."
      >
        <Link className={buttonClass("primary", "px-4 py-2.5")} href={GITHUB_URL}>
          <Icon name="github" />
          View on GitHub
        </Link>
        <Link className={buttonClass("secondary", "px-4 py-2.5")} href="/register">
          <Icon name="arrow-right" />
          Try the cloud for free
        </Link>
      </Hero>

      <Section eyebrow="Why open source" title="Trust through transparency">
        <CardGrid items={REASONS} />
      </Section>

      <Section eyebrow="Stack" title="Built on boring, proven technology" tone="card">
        <CardGrid items={STACK} />
      </Section>

      <Section
        eyebrow="Run it yourself"
        title="Up and running in five commands"
        text="You need Node.js 20+ and a MongoDB database. AI, storage and mail are optional and switched on through environment variables."
      >
        <div className={cardClass}>
          <pre className="overflow-auto rounded-xl bg-paper p-4 text-xs leading-6">{SETUP}</pre>
        </div>
        <p className="mt-4 text-sm text-muted">
          Want help with a production setup?{" "}
          <Link className="font-medium text-accent hover:underline" href="/contact?topic=self-hosted">
            Talk to us
          </Link>
          .
        </p>
      </Section>

      <CtaBand title="Contribute, self-host or just start for free" />
    </>
  );
}
