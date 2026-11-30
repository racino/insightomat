import Link from "next/link";
import { redirect } from "next/navigation";
import { CountPill, PageIntro, StatusBadge, linkButton } from "@/components/brand";
import { Icon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { listDashboards } from "@/lib/dashboards";
import { formatDate } from "@/lib/labels";
import { visibleNodeIds } from "@/lib/library";
import { teamPulse, teamSurveys } from "@/lib/repo";
import { cardClass } from "@/lib/styles";

export const metadata = { title: "Pulpit" };

function tileCount(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return "1 kafelek";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} kafelki`;
  return `${count} kafelków`;
}

function weekHint(delta) {
  if (!delta) return "tyle samo co tydzień wcześniej";
  const formatted = new Intl.NumberFormat("pl-PL").format(Math.abs(delta));
  return `${delta > 0 ? "+" : "−"}${formatted} wobec poprzedniego tygodnia`;
}

function weekTone(delta) {
  if (!delta) return "text-muted";
  return delta > 0 ? "text-emerald-700" : "text-rose-700";
}

function attentionDetail(item) {
  if (item.kind === "closing") return `Zbieranie „${item.collector}” kończy się ${formatDate(item.at)}`;
  if (item.kind === "draft") return "Nieopublikowany szkic";
  return "Włączona, bez odpowiedzi";
}

export default async function DashboardPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const [surveyIds, dashboardIds] = await Promise.all([
    visibleNodeIds(ctx, "survey"),
    visibleNodeIds(ctx, "dashboard"),
  ]);
  const [surveyList, dashboardList, pulse] = await Promise.all([
    teamSurveys(ctx.teamId),
    listDashboards(ctx.teamId),
    teamPulse(ctx.teamId, surveyIds),
  ]);
  const allowedSurveys = new Set(surveyIds);
  const allowedDashboards = new Set(dashboardIds);
  const surveys = {
    ...surveyList,
    items: surveyList.items.filter((item) => allowedSurveys.has(item.id)),
  };
  surveys.responses = surveys.items.reduce((sum, item) => sum + item.responses, 0);
  surveys.open = surveys.items.filter((item) => item.status === "open").length;
  const dashboards = { items: dashboardList.items.filter((item) => allowedDashboards.has(item.id)) };
  const surveyItems = surveys.items.slice(0, 6);
  const dashboardItems = dashboards.items.slice(0, 6);
  return (
    <div className="space-y-6">
      <PageIntro title={`Witaj, ${ctx.user.name}`} text="Ankiety i dashboardy, które możesz otworzyć, odpowiedzi z ostatniego tygodnia i rzeczy do zrobienia.">
        <Link className={linkButton()} href="/ankiety">
          <Icon name="plus" />
          Nowa ankieta
        </Link>
        <Link className={linkButton("secondary")} href="/ankiety">
          <Icon name="plus" />
          Nowy dashboard
        </Link>
      </PageIntro>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Ankiety" value={surveys.items.length} />
        <Stat label="Włączone" value={surveys.open} />
        <Stat label="Odpowiedzi" value={surveys.responses} />
        <Stat label="Dashboardy" value={dashboards.items.length} href="/ankiety" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Stat label="Ostatnie 7 dni" value={pulse.week.current} hint={weekHint(pulse.week.delta)} hintClass={weekTone(pulse.week.delta)} />
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Ostatnie odpowiedzi</h2>
          {pulse.recent.length ? (
            <div className="space-y-3">
              {pulse.recent.map((item) => (
                <Link key={item.id} href={item.href} className={`${cardClass} block hover:border-accent`}>
                  <span className="block font-medium">{item.title}</span>
                  <span className="mt-1 block text-sm text-muted">{formatDate(item.completedAt)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Brak odpowiedzi w zespole.</p>
          )}
        </section>
      </div>
      {pulse.attention.length ? (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            Do zrobienia
            <CountPill count={pulse.attention.length} />
          </h2>
          <div className="space-y-3">
            {pulse.attention.map((item) => (
              <Link key={item.id} href={item.href} className={`${cardClass} flex items-center justify-between gap-3 hover:border-accent`}>
                <span>
                  <span className="block font-medium">{item.title}</span>
                  <span className="mt-1 block text-sm text-muted">{attentionDetail(item)}</span>
                </span>
                <Icon name="arrow-right" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name="surveys" className="h-5 w-5" />
              Ankiety
              <CountPill count={surveys.items.length} />
            </h2>
            <Link className={linkButton("ghost")} href="/ankiety">
              Wszystkie
              <Icon name="arrow-right" />
            </Link>
          </div>
          {surveyItems.length ? (
            <div className="space-y-3">
              {surveyItems.map((survey) => (
                <Link key={survey.id} href={`/ankiety/${survey.id}`} className={`${cardClass} flex items-center justify-between gap-3 hover:border-accent`}>
                  <span>
                    <span className="block font-medium">{survey.title}</span>
                    <span className="mt-1 block text-sm text-muted">
                      {survey.responses} odpowiedzi · {formatDate(survey.updatedAt)}
                    </span>
                  </span>
                  <StatusBadge status={survey.status} />
                </Link>
              ))}
            </div>
          ) : (
            <ColumnEmpty text="Nie masz jeszcze ankiet." action="Utwórz ankietę" href="/ankiety" />
          )}
        </section>
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name="dashboard" className="h-5 w-5" />
              Dashboardy
              <CountPill count={dashboards.items.length} />
            </h2>
            <Link className={linkButton("ghost")} href="/ankiety">
              Wszystkie
              <Icon name="arrow-right" />
            </Link>
          </div>
          {dashboardItems.length ? (
            <div className="space-y-3">
              {dashboardItems.map((dashboard) => (
                <Link key={dashboard.id} href={`/dashboardy/${dashboard.id}`} className={`${cardClass} flex items-center justify-between gap-3 hover:border-accent`}>
                  <span>
                    <span className="block font-medium">{dashboard.name}</span>
                    <span className="mt-1 block text-sm text-muted">
                      {tileCount(dashboard.widgets)}
                      {dashboard.description ? ` · ${dashboard.description}` : ""} · {formatDate(dashboard.updatedAt)}
                    </span>
                  </span>
                  <Icon name="arrow-right" />
                </Link>
              ))}
            </div>
          ) : (
            <ColumnEmpty text="Nie masz jeszcze dashboardów." action="Utwórz dashboard" href="/ankiety" />
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, href, hint, hintClass = "text-muted" }) {
  const body = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className={`mt-1 text-sm ${hintClass}`}>{hint}</p> : null}
    </>
  );
  if (!href) return <div className={cardClass}>{body}</div>;
  return (
    <Link href={href} className={`${cardClass} block hover:border-accent`}>
      {body}
    </Link>
  );
}

function ColumnEmpty({ text, action, href }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-card px-5 py-8 text-center">
      <p className="text-sm text-muted">{text}</p>
      <Link className={`${linkButton()} mt-4`} href={href}>
        <Icon name="plus" />
        {action}
      </Link>
    </div>
  );
}
