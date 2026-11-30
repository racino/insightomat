import { EmptyState } from "@/components/brand";
import { DraftBar } from "@/components/DraftBar";
import { SurveySwitcher } from "@/components/SurveySwitcher";
import { SurveyTabs } from "@/components/SurveyTabs";
import { getSession } from "@/lib/auth";
import { loadWorkspace, teamSurveys } from "@/lib/repo";
import { redirect } from "next/navigation";

export default async function SurveyLayout({ children, params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const [workspace, catalog] = await Promise.all([
    loadWorkspace(ctx.teamId, id, ctx.role !== "viewer"),
    teamSurveys(ctx.teamId),
  ]);
  if (!workspace) {
    return <EmptyState title="Nie znaleziono ankiety" text="Ta ankieta nie należy do aktywnego zespołu." />;
  }
  const surveys = catalog.items.map((item) => ({
    id: item.id,
    title: item.id === id ? workspace.survey.title : item.title,
    status: item.status,
  }));
  if (!surveys.some((item) => item.id === id)) {
    surveys.unshift({ id, title: workspace.survey.title, status: workspace.survey.status });
  }
  return (
    <div className="space-y-6">
      <DraftBar survey={workspace.survey} canWrite={ctx.role !== "viewer"} />
      <SurveySwitcher teamId={ctx.teamId} surveyId={id} title={workspace.survey.title} surveys={surveys} />
      <SurveyTabs
        id={id}
        count={workspace.responseCount}
        publicUrl={workspace.collectors.find((collector) => collector.type === "link")?.url || ""}
      />
      {children}
    </div>
  );
}

