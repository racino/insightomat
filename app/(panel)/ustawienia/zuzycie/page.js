import Link from "next/link";
import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { UsageChart } from "@/components/UsageChart";
import { Icon } from "@/components/icons";
import { Notice } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { buttonClass, cardClass, fieldClass } from "@/lib/styles";
import { ACCOUNT_EMAIL_LIMIT_MESSAGE, emailQuota, usageReport } from "@/lib/usage";

export const metadata = { title: "Zużycie" };

const numberFormat = new Intl.NumberFormat("pl-PL");

function num(value) {
  return numberFormat.format(value || 0);
}

function mb(value) {
  return new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 3 }).format(value || 0);
}

const CARDS = [
  { key: "tokens", label: "Tokeny" },
  { key: "surveysSent", label: "Wysłane ankiety" },
  { key: "emailsSent", label: "Wysłane e-maile" },
  { key: "apiOperations", label: "Operacje API" },
  { key: "storageMb", label: "Przechowywanie" },
];

export default async function UsagePage({ searchParams }) {
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const requestedTeam = typeof sp.teamId === "string" ? sp.teamId : "";
  const teamId = ctx.teams.some((team) => team.id === requestedTeam) ? requestedTeam : ctx.teamId;
  const [report, quota] = await Promise.all([
    usageReport({
      teamId,
      surveyId: typeof sp.surveyId === "string" ? sp.surveyId : "",
      from: typeof sp.from === "string" ? sp.from : "",
      to: typeof sp.to === "string" ? sp.to : "",
    }),
    emailQuota(teamId),
  ]);
  const idle = CARDS.every((card) => !report.totals[card.key]);
  const rows = [...report.days].reverse();
  return (
    <div className="space-y-6">
      <PageIntro title="Zużycie" text="Dzienne zużycie zespołu. Wybierz zakres, zespół i ankietę." />
      <SettingsTabs />
      <Notice tone="info">Limit dzienny jest pokazowy. Przekroczenie nie zatrzymuje wysyłki, AI ani API.</Notice>
      {quota.reached ? <Notice tone="error">{ACCOUNT_EMAIL_LIMIT_MESSAGE}</Notice> : null}
      <form
        key={`${report.teamId}-${report.surveyId}-${report.from}-${report.to}`}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4"
        method="get"
      >
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Od</span>
          <input className={fieldClass} type="date" name="from" defaultValue={report.from} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Do</span>
          <input className={fieldClass} type="date" name="to" defaultValue={report.to} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Zespół</span>
          <select className={fieldClass} name="teamId" defaultValue={report.teamId}>
            {ctx.teams.map((team) => (
              <option key={team.id} value={team.id}>{team.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Ankieta</span>
          <select className={fieldClass} name="surveyId" defaultValue={report.surveyId}>
            <option value="">Wszystkie</option>
            <option value="none">Bez ankiety</option>
            {report.surveys.map((survey) => (
              <option key={survey.id} value={survey.id}>{survey.title}</option>
            ))}
          </select>
        </label>
        <button className={buttonClass()} type="submit"><Icon name="filter" />Filtruj</button>
        <Link className={buttonClass("secondary")} href="/ustawienia/zuzycie"><Icon name="eraser" />Wyczyść</Link>
      </form>
      {idle ? <Notice tone="info">Licznik rusza od bieżących działań. Wcześniejsze wysyłki nie są w tym widoku.</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {CARDS.map((card) => (
          <div key={card.key} className={cardClass}>
            <p className="text-sm text-muted">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">
              {card.key === "storageMb" ? `${mb(report.totals[card.key])} MB` : num(report.totals[card.key])}
            </p>
            <p className="mt-2 text-sm text-muted">
              Limit dzienny: {card.key === "storageMb" ? `${num(report.limits[card.key])} MB` : num(report.limits[card.key])}
            </p>
            {card.key === "tokens" && report.totals.tokens ? (
              <p className="mt-1 text-xs text-muted">
                prompt {num(report.totals.promptTokens)} · completion {num(report.totals.completionTokens)}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <div className={cardClass}>
        <UsageChart days={report.days} limits={report.limits} />
      </div>
      <div className={`${cardClass} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="px-3 py-2 font-medium whitespace-nowrap">Data</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Tokeny</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Ankiety</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">E-maile</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Operacje API</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">Dane (MB)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((day) => (
              <tr key={day.day} className="border-b border-line last:border-0">
                <td className="px-3 py-2">{day.label}</td>
                <td className={cellClass(day.over.tokens)}>{num(day.tokens)}</td>
                <td className={cellClass(day.over.surveysSent)}>{num(day.surveysSent)}</td>
                <td className={cellClass(day.over.emailsSent)}>{num(day.emailsSent)}</td>
                <td className={cellClass(day.over.apiOperations)}>{num(day.apiOperations)}</td>
                <td className={cellClass(day.over.storageMb)}>{mb(day.storageMb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function cellClass(over) {
  return `px-3 py-2 text-right tabular-nums ${over ? "bg-rose-50 font-medium text-rose-800" : ""}`;
}
