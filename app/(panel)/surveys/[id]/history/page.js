import { redirect } from "next/navigation";
import { HistoryPanel } from "@/components/HistoryPanel";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { nodeAccess } from "@/lib/library";
import { surveyInTeam } from "@/lib/repo";
import { listRevisions } from "@/lib/revisions";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Survey history") };
}

export default async function HistoryPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const access = await nodeAccess(ctx, "survey", id);
  if (access === "none") return null;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return null;
  const revisions = await listRevisions(survey);
  return <HistoryPanel surveyId={id} revisions={revisions} canWrite={access === "edit"} versioning={survey.versioning !== false} />;
}