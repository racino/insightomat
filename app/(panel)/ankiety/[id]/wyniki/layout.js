import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AnalysisBar } from "@/components/AnalysisBar";
import { getSession } from "@/lib/auth";
import { surveyCollectorOptions } from "@/lib/repo";

export default async function ResultsLayout({ children, params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const collectors = await surveyCollectorOptions(ctx.teamId, id);
  if (!collectors) return null;
  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <AnalysisBar surveyId={id} collectors={collectors} />
      </Suspense>
      {children}
    </div>
  );
}
