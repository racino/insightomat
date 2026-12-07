import { redirect } from "next/navigation";
import { ResultsView } from "@/components/ResultsView";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { translator } from "@/lib/locale/server";
import { nodeAccess } from "@/lib/library";
import { resultFilters, resultsBundle } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Charts") };
}

export default async function ChartsPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const access = await nodeAccess(ctx, "survey", id);
  if (access === "none") return null;
  const bundle = await resultsBundle(ctx.teamId, id, resultFilters(sp), { includeResponses: false });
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