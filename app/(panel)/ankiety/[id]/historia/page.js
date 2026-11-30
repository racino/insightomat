import { redirect } from "next/navigation";
import { HistoryPanel } from "@/components/HistoryPanel";
import { getSession } from "@/lib/auth";
import { surveyInTeam } from "@/lib/repo";
import { listRevisions } from "@/lib/revisions";

export const metadata = { title: "Historia zmian" };

export default async function HistoryPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return null;
  const revisions = await listRevisions(survey);
  return <HistoryPanel surveyId={id} revisions={revisions} canWrite={ctx.role !== "viewer"} versioning={survey.versioning !== false} />;
}
