import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageIntro, linkButton } from "@/components/brand";
import { DashboardCreate } from "@/components/DashboardCreate";
import { Icon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { listDashboards } from "@/lib/dashboards";
import { formatDate } from "@/lib/labels";
import { cardClass } from "@/lib/styles";

function tileCount(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return "1 kafelek";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} kafelki`;
  return `${count} kafelków`;
}

export const metadata = { title: "Dashboardy" };

export default async function DashboardsPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const data = await listDashboards(ctx.teamId);
  const canWrite = ctx.role !== "viewer";
  return (
    <div className="space-y-6">
      <PageIntro title="Dashboardy" text={`${data.items.length} w zespole. Każdy kafelek liczy się na nowo z odpowiedzi.`} />
      {canWrite ? <DashboardCreate /> : null}
      {data.items.length ? (
        <div className="space-y-3">
          {data.items.map((dashboard) => (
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
        <EmptyState title="Nie masz jeszcze dashboardów" text="Ułóż widok z odpowiedzi, pól ukrytych, placówek i sentymentu.">
          {!canWrite ? <Link className={linkButton("secondary")} href="/ankiety"><Icon name="surveys" />Ankiety</Link> : null}
        </EmptyState>
      )}
    </div>
  );
}
