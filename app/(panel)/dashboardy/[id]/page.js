import { notFound, redirect } from "next/navigation";
import { DashboardView } from "@/components/DashboardView";
import { getSession } from "@/lib/auth";
import { dashboardProperties, getDashboard } from "@/lib/dashboards";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ params, searchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const [view, properties] = await Promise.all([getDashboard(ctx.teamId, id), dashboardProperties(ctx.teamId)]);
  if (view.error) notFound();
  return (
    <DashboardView
      dashboard={view.dashboard}
      widgets={view.widgets}
      properties={properties}
      canWrite={ctx.role !== "viewer"}
      truncated={view.truncated}
      limit={view.limit}
      viewRange={view.range}
      editing={String(query.widget || "")}
    />
  );
}
