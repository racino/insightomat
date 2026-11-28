import { EmptyState } from "@/components/brand";
import { SurveyHeader } from "@/components/SurveyHeader";
import { SurveyTabs } from "@/components/SurveyTabs";
import { getSession } from "@/lib/auth";
import { loadWorkspace } from "@/lib/repo";
import { redirect } from "next/navigation";

export default async function SurveyLayout({ children, params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx.teamId, id, ctx.role !== "viewer");
  if (!workspace) {
    return <EmptyState title="Nie znaleziono ankiety" text="Ta ankieta nie należy do aktywnego zespołu." />;
  }
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <SurveyHeader survey={workspace.survey} canWrite={ctx.role !== "viewer"} />
      <SurveyTabs id={id} count={workspace.responseCount} />
      {children}
    </div>
  );
}
