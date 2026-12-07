import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { ResultFiltersPanel } from "@/components/ResultFiltersPanel";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { visibleNodeIds } from "@/lib/library";
import { listSavedFilters } from "@/lib/savedFilters";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Filters") };
}

export default async function FiltersPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t } = await translator();
  const [filters, allowed] = await Promise.all([listSavedFilters(ctx.teamId), visibleNodeIds(ctx, "survey")]);
  const visible = new Set(allowed);
  return (
    <div className="space-y-6">
      <PageIntro title={t("Filters")} text={t("Saved filters for results. Build a set on survey results; rename or delete here.")} />
      <SettingsTabs />
      <ResultFiltersPanel canManage={ctx.role !== "viewer"} filters={filters.filter((filter) => visible.has(filter.surveyId))} />
    </div>
  );
}