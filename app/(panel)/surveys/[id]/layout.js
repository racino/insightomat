import { EmptyState } from "@/components/brand";
import { DraftBar } from "@/components/DraftBar";
import { SurveySwitcher } from "@/components/SurveySwitcher";
import { SurveyTabs } from "@/components/SurveyTabs";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { visibleNodeIds } from "@/lib/library";
import { loadWorkspace, teamSurveys } from "@/lib/repo";

export default async function SurveyLayout({ children, params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) return null;
  const { t } = await translator();
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) {
    return <EmptyState title={t("Survey not found")} text={t("Survey does not belong to the active team.")} />;
  }
  const catalog = await teamSurveys(ctx.teamId);
  const allowed = new Set(await visibleNodeIds(ctx, "survey"));
  const canWrite = workspace.access === "edit";
  const surveys = catalog.items.filter((item) => allowed.has(item.id)).map((item) => ({
    id: item.id,
    title: item.id === id ? workspace.survey.title : item.title,
    status: item.status,
  }));
  if (!surveys.some((item) => item.id === id)) {
    surveys.unshift({ id, title: workspace.survey.title, status: workspace.survey.status });
  }
  return (
    <div className="space-y-6">
      <DraftBar survey={workspace.survey} canWrite={canWrite} />
      <SurveySwitcher surveyId={id} title={workspace.survey.title} surveys={surveys} />
      <SurveyTabs
        id={id}
        count={workspace.responseCount}
        publicUrl={workspace.collectors.find((collector) => collector.type === "link")?.url || ""}
      />
      {children}
    </div>
  );
}