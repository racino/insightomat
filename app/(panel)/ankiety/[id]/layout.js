import { EmptyState } from "@/components/brand";
import { DraftBar } from "@/components/DraftBar";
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
    <div className="space-y-6">
      <DraftBar survey={workspace.survey} canWrite={ctx.role !== "viewer"} />
      <SurveyTabs
        id={id}
        count={workspace.responseCount}
        publicUrl={workspace.collectors.find((collector) => collector.type === "link")?.url || ""}
      />
      {children}
    </div>
  );
}

