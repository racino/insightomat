import Link from "next/link";
import { Icon } from "@/components/icons";
import { CLAIM, FAQ, PROMO } from "@/lib/site";
import { buttonClass, cardClass } from "@/lib/styles";

export function Eyebrow({ children }) {
  return <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">{children}</p>;
}

export function PromoBadge() {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-xs font-medium text-ink">
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      {PROMO}
    </span>
  );
}

export function Hero({ eyebrow, title, text, children }) {
  return (
    <section className="border-b border-line bg-card">
      <div className="mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-24">
        <div className="max-w-3xl">
          <PromoBadge />
          {eyebrow ? <div className="mt-6"><Eyebrow>{eyebrow}</Eyebrow></div> : null}
          <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-6xl">{title}</h1>
          {text ? <p className="mt-5 text-lg leading-8 text-muted">{text}</p> : null}
          {children ? <div className="mt-8 flex flex-wrap gap-3">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function PrimaryCtas({ contactTopic = "self-hosted" }) {
  return (
    <>
      <Link className={buttonClass("primary", "px-4 py-2.5")} href="/register">
        <Icon name="arrow-right" />
        Start free
      </Link>
      <Link className={buttonClass("secondary", "px-4 py-2.5")} href={`/contact?topic=${contactTopic}`}>
        <Icon name="chat" />
        Talk to us about self-hosting
      </Link>
    </>
  );
}

export function Section({ eyebrow, title, text, tone = "paper", children }) {
  return (
    <section className={tone === "card" ? "border-y border-line bg-card" : ""}>
      <div className="mx-auto max-w-6xl px-4 py-16 md:px-8">
        {title ? (
          <div className="max-w-2xl">
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            <h2 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>
            {text ? <p className="mt-3 text-base leading-7 text-muted">{text}</p> : null}
          </div>
        ) : null}
        <div className={title ? "mt-10" : ""}>{children}</div>
      </div>
    </section>
  );
}

function IconTile({ name }) {
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-dark">
      <Icon name={name} className="h-5 w-5" />
    </span>
  );
}

export function CardGrid({ items, columns = 3 }) {
  const cols = columns === 4 ? "md:grid-cols-2 lg:grid-cols-4" : columns === 2 ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3";
  return (
    <div className={`grid gap-4 ${cols}`}>
      {items.map((item) => {
        const body = (
          <>
            {item.icon ? <IconTile name={item.icon} /> : null}
            <h3 className={`${item.icon ? "mt-4" : ""} text-base font-semibold`}>{item.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted">{item.text}</p>
            {item.href ? (
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent">
                Learn more
                <Icon name="arrow-right" />
              </span>
            ) : null}
          </>
        );
        return item.href ? (
          <Link key={item.title} href={item.href} className={`${cardClass} block transition hover:border-accent`}>
            {body}
          </Link>
        ) : (
          <div key={item.title} className={cardClass}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export function FeatureGroup({ group, limit }) {
  const items = limit ? group.items.slice(0, limit) : group.items;
  return (
    <div id={group.id} className="grid scroll-mt-24 gap-6 lg:grid-cols-[260px_1fr]">
      <div>
        <IconTile name={group.icon} />
        <h3 className="mt-4 text-xl font-semibold">{group.title}</h3>
        <p className="mt-2 text-sm leading-6 text-muted">{group.text}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.title} className="rounded-xl border border-line bg-card p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Icon name="check" className="h-4 w-4 text-accent" />
              {item.title}
            </p>
            <p className="mt-1.5 text-sm leading-6 text-muted">{item.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DeployCards({ options, contact = true }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {options.map((option) => (
        <div key={option.id} className={`${cardClass} flex flex-col`}>
          <IconTile name={option.icon} />
          <h3 className="mt-4 text-base font-semibold">{option.title}</h3>
          <p className="mt-2 text-sm leading-6 text-muted">{option.text}</p>
          <ul className="mt-4 space-y-2 text-sm">
            {option.points.map((point) => (
              <li key={point} className="flex items-center gap-2">
                <Icon name="check" className="h-4 w-4 text-accent" />
                {point}
              </li>
            ))}
          </ul>
          {contact ? (
            <div className="mt-auto pt-5">
              {option.id === "cloud" ? (
                <Link className={buttonClass("primary", "w-full")} href="/register">
                  <Icon name="arrow-right" />
                  Start free
                </Link>
              ) : (
                <Link className={buttonClass("secondary", "w-full")} href={`/contact?topic=${option.id}`}>
                  <Icon name="chat" />
                  Talk to us
                </Link>
              )}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function StatRow({ stats }) {
  return (
    <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className={cardClass}>
          <dt className="text-sm text-muted">{stat.label}</dt>
          <dd className="mt-1 text-3xl font-semibold tracking-tight text-accent-dark">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FaqList({ items = FAQ }) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-card">
      {items.map((item) => (
        <details key={item.q} className="group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            {item.q}
            <Icon name="chevron-down" className="h-4 w-4 text-muted transition group-open:rotate-180" />
          </summary>
          <p className="mt-2 text-sm leading-6 text-muted">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

export function CtaBand({ title = "Start listening to your customers today", text, contactTopic }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 md:px-8">
      <div className="rounded-3xl bg-accent px-6 py-12 text-white md:px-12">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">{CLAIM}</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-3 max-w-2xl text-base leading-7 text-white/80">
          {text || `${PROMO} Open source, secure and ready to run in our cloud or on your own servers.`}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className={buttonClass("secondary", "px-4 py-2.5")} href="/register">
            <Icon name="arrow-right" />
            Start free
          </Link>
          <Link className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/40 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10" href={`/contact?topic=${contactTopic || "self-hosted"}`}>
            <Icon name="chat" />
            Talk to us about self-hosting
          </Link>
        </div>
      </div>
    </section>
  );
}
