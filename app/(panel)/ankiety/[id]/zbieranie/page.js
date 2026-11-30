import { redirect } from "next/navigation";
import { CollectorsPanel } from "@/components/CollectorsPanel";
import { SurveyHeader } from "@/components/SurveyHeader";
import { getSession } from "@/lib/auth";
import { mailConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { listAttributeKeys } from "@/lib/contacts";
import { loadWorkspace } from "@/lib/repo";
import { noticeClass } from "@/lib/styles";
import { Team } from "@/models";

export const metadata = { title: "Zbieranie odpowiedzi" };

export default async function CollectPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  const canWrite = workspace.access === "edit";
  await connectDb();
  const [team, attributeKeys] = await Promise.all([
    Team.findById(ctx.teamId).select("smtp").lean(),
    listAttributeKeys(ctx.teamId),
  ]);
  return (
    <div className="space-y-4">
      <SurveyHeader survey={workspace.survey} canWrite={canWrite} />
      {workspace.survey.status !== "open" ? (
        <p className={noticeClass("info")}>
          Zbieranie jest wyłączone. Odbiorcy zobaczą ankietę, gdy je włączysz.
        </p>
      ) : null}
      <CollectorsPanel surveyId={id} surveyTitle={workspace.survey.title} collectors={workspace.collectors} canWrite={canWrite} mailReady={mailConfigured(team)} attributeKeys={attributeKeys} accountEmail={ctx.user.email} />
    </div>
  );
}
