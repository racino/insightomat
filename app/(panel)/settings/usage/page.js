import Link from "next/link";
import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { UsageChart } from "@/components/UsageChart";
import { Icon } from "@/components/icons";
import { Notice } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { buttonClass, cardClass, fieldClass } from "@/lib/styles";
import { emailLimitText, emailQuota, usageReport } from "@/lib/usage";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Usage") };
}

export default async function UsagePage({ searchParams }) {
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t, locale } = await translator();
  const numberFormat = new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB");
  const mbFormat = new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { maximumFractionDigits: 3 });
  function num(value) {
    return numberFormat.format(value || 0);
  }
  function mb(value) {
    return mbFormat.format(value || 0);
  }
  const CARDS = [
    { key: "tokens", label: t("Tokens") },
    { key: "surveysSent", label: t("Surveys sent") },
    { key: "emailsSent", label: t("Emails sent") },
    { key: "apiOperations", label: t("API operations") },
    { key: "storageMb", label: t("Storage") },
  ];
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
      <PageIntro title={t("Usage")} text={t("Daily team usage. Pick a range, team, and survey.")} />
      <SettingsTabs />
      <Notice tone="info">{t("Counts show daily limits for illustration. Going over does not stop mail, AI, or the API.")}</Notice>
      {quota.reached ? <Notice tone="error">{emailLimitText(locale)}</Notice> : null}
      <form
        key={`${report.teamId}-${report.surveyId}-${report.from}-${report.to}`}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4"
        method="get"
      >
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Date from")}</span>
          <input className={fieldClass} type="date" name="from" defaultValue={report.from} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Date to")}</span>
          <input className={fieldClass} type="date" name="to" defaultValue={report.to} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Team")}</span>
          <select className={fieldClass} name="teamId" defaultValue={report.teamId}>
            {ctx.teams.map((team) => (
              <option key={team.id} value={team.id}>{team.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Survey")}</span>
          <select className={fieldClass} name="surveyId" defaultValue={report.surveyId}>
            <option value="">{t("All surveys")}</option>
            <option value="none">{t("No survey")}</option>
            {report.surveys.map((survey) => (
              <option key={survey.id} value={survey.id}>{survey.title}</option>
            ))}
          </select>
        </label>
        <button className={buttonClass()} type="submit"><Icon name="filter" />{t("Filter")}</button>
        <Link className={buttonClass("secondary")} href="/settings/usage"><Icon name="eraser" />{t("Clear")}</Link>
      </form>
      {idle ? <Notice tone="info">{t("Usage counters start from current activity. Earlier sends are not in this view.")}</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {CARDS.map((card) => (
          <div key={card.key} className={cardClass}>
            <p className="text-sm text-muted">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">
              {card.key === "storageMb" ? `${mb(report.totals[card.key])} MB` : num(report.totals[card.key])}
            </p>
            <p className="mt-2 text-sm text-muted">
              {card.key === "storageMb" ? t("Daily limit: {value} MB", { value: num(report.limits[card.key]) }) : t("Daily limit: {value}", { value: num(report.limits[card.key]) })}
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
              <th className="px-3 py-2 font-medium whitespace-nowrap">{t("Date")}</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{t("Tokens")}</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{t("Surveys")}</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{t("Emails")}</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{t("API operations")}</th>
              <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{t("Data (MB)")}</th>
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