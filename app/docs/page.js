import Link from "next/link";
import { AUTH_LABELS, curlExample, operationsByGroup } from "@/lib/account/catalog";
import { Logo, PageIntro } from "@/components/brand";
import { Icon } from "@/components/icons";
import { appUrl } from "@/lib/config";
import { translator } from "@/lib/locale/server";
import { buttonClass, cardClass } from "@/lib/styles";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("API documentation") };
}

const methodClass = {
  GET: "bg-paper text-muted",
  POST: "bg-accent-soft text-accent-dark",
  PUT: "bg-amber-50 text-amber-800",
  PATCH: "bg-amber-50 text-amber-800",
  DELETE: "bg-rose-50 text-rose-700",
};

function ArgList({ operation, t }) {
  const args = Object.entries(operation.args || {});
  if (!args.length && !operation.action) return null;
  return (
    <ul className="mt-3 space-y-1 text-sm text-muted">
      {operation.action ? <li><code className="text-ink">action</code> · body · {t(operation.action)}</li> : null}
      {args.map(([key, spec]) => (
        <li key={key}>
          <code className="text-ink">{spec.from || key}</code>
          {" · "}
          {spec.in || "body"}
          {spec.required ? ` · ${t("Required")}` : ""}
          {spec.description ? ` · ${t(spec.description)}` : ""}
        </li>
      ))}
    </ul>
  );
}

export default async function DocsPage() {
  const { t } = await translator();
  const base = appUrl();
  const mcp = {
    mcpServers: {
      ankiety: {
        url: `${base}/api/mcp`,
        headers: { Authorization: "Bearer ak_…" },
      },
    },
  };
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 md:px-8">
          <Logo href="/docs" />
          <div className="flex gap-2">
            <Link className={buttonClass("secondary")} href="/api/openapi.json"><Icon name="download" />OpenAPI</Link>
            <Link className={buttonClass()} href="/login"><Icon name="login" />{t("Log in")}</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 md:px-8">
        <PageIntro
          title={t("Public API")}
          text={t("Open API account features return errors as JSON with an error field.")}
        />
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">{t("Authorization")}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            {t("After login the browser gets an ankiety_session cookie. External clients and the MCP server use Authorization: Bearer ak_…. The team owner creates the key in Settings. It works with that person's current team role. SMTP passwords and key secrets are not returned.")}
          </p>
          <pre className="mt-4 overflow-auto rounded-xl bg-paper p-3 text-xs leading-5">{`curl -s -H "Authorization: Bearer ak_…" \\\n  "${base}/api/me"`}</pre>
          <h3 className="mt-6 text-base font-semibold">{t("MCP server")}</h3>
          <p className="mt-2 text-sm leading-6 text-muted">
            {t("Streamable HTTP at /api/mcp. Same account operations as REST, except login and file export. The panel agent calls this server in-process.")}
          </p>
          <pre className="mt-4 overflow-auto rounded-xl bg-paper p-3 text-xs leading-5">{JSON.stringify(mcp, null, 2)}</pre>
        </section>
        {operationsByGroup().map((group) => (
          <section key={group.name} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{t(group.name)}</h2>
              {group.text ? <p className="mt-1 text-sm text-muted">{t(group.text)}</p> : null}
            </div>
            {group.operations.map((operation) => (
                <article key={operation.name} id={operation.name} className={cardClass}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${methodClass[operation.method] || methodClass.GET}`}>{operation.method}</span>
                    <code className="text-sm">{operation.path}</code>
                    <span className="text-xs text-muted">{t(AUTH_LABELS[operation.auth] || operation.auth)}</span>
                    {operation.mcp === false && operation.group !== "Respondent" && operation.group !== "Session" ? (
                      <span className="text-xs text-muted">{t("REST only")}</span>
                    ) : null}
                  </div>
                  <p className="mt-3 text-sm">{t(operation.summary)}</p>
                  {operation.note ? <p className="mt-1 text-sm text-muted">{t(operation.note)}</p> : null}
                  <ArgList operation={operation} t={t} />
                  <pre className="mt-3 overflow-auto rounded-xl bg-paper p-3 text-xs leading-5">{curlExample(operation, base)}</pre>
                </article>
              ))}
          </section>
        ))}
      </main>
    </div>
  );
}