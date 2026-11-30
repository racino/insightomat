import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { ResultFiltersPanel } from "@/components/ResultFiltersPanel";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { visibleNodeIds } from "@/lib/library";
import { listSavedFilters } from "@/lib/savedFilters";

export const metadata = { title: "Filtry" };

export default async function FiltersPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const [filters, allowed] = await Promise.all([listSavedFilters(ctx.teamId), visibleNodeIds(ctx, "survey")]);
  const visible = new Set(allowed);
  return (
    <div className="space-y-6">
      <PageIntro title="Filtry" text="Zapisane filtry wyników. Zestaw układasz na wynikach ankiety, a tutaj zmieniasz nazwę albo usuwasz." />
      <SettingsTabs />
      <ResultFiltersPanel canManage={ctx.role !== "viewer"} filters={filters.filter((filter) => visible.has(filter.surveyId))} />
    </div>
  );
}
