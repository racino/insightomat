import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AnalysisBar } from "@/components/AnalysisBar";
import { getSession } from "@/lib/auth";
import { nodeAccess } from "@/lib/library";
import { resultBar } from "@/lib/repo";

export default async function ResultsLayout({ children, params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const access = await nodeAccess(ctx, "survey", id);
  if (access === "none") return null;
  const bar = await resultBar(ctx.teamId, id);
  if (!bar) return null;
  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <AnalysisBar
          surveyId={id}
          collectors={bar.collectors}
          questions={bar.questions}
          savedFilters={bar.savedFilters}
          canWrite={access === "edit"}
        />
      </Suspense>
      {children}
    </div>
  );
}
