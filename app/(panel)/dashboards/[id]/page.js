import { notFound, redirect } from "next/navigation";
import { DashboardView } from "@/components/DashboardView";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { dashboardProperties, getDashboard } from "@/lib/dashboards";
import { nodeAccess, visibleNodeIds } from "@/lib/library";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Dashboard") };
}

export default async function DashboardPage({ params, searchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const access = await nodeAccess(ctx, "dashboard", id);
  if (access === "none") notFound();
  const allowed = access === "edit" ? new Set(await visibleNodeIds(ctx, "survey")) : null;
  const [view, properties] = await Promise.all([
    getDashboard(ctx.teamId, id),
    allowed ? dashboardProperties(ctx.teamId, allowed) : Promise.resolve(null),
  ]);
  if (view.error) notFound();
  return (
    <DashboardView
      dashboard={view.dashboard}
      widgets={view.widgets}
      properties={properties}
      canWrite={access === "edit"}
      truncated={view.truncated}
      limit={view.limit}
      viewRange={view.range}
      editing={String(query.widget || "")}
    />
  );
}