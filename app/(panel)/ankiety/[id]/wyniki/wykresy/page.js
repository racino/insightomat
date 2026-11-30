import { redirect } from "next/navigation";
import { ResultsView } from "@/components/ResultsView";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { nodeAccess } from "@/lib/library";
import { resultFilters, resultsBundle } from "@/lib/repo";

export const metadata = { title: "Wykresy" };

export default async function ChartsPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const access = await nodeAccess(ctx, "survey", id);
  if (access === "none") return null;
  const bundle = await resultsBundle(ctx.teamId, id, resultFilters(sp), { includeResponses: false });
  if (!bundle) return null;
  return (
    <ResultsView
      surveyId={id}
      summary={bundle.summary}
      total={bundle.total}
      limited={bundle.limited}
      aiSummary={bundle.survey.aiSummary}
      aiEnabled={aiEnabled()}
      canWrite={access === "edit"}
    />
  );
}
