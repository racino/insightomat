import { redirect } from "next/navigation";
import { EmptyState, PageIntro } from "@/components/brand";
import { NewSurvey } from "@/components/NewSurvey";
import { SurveyCards } from "@/components/SurveyCards";
import { aiEnabled } from "@/lib/config";
import { getSession } from "@/lib/auth";
import { formatDate } from "@/lib/labels";
import { teamSurveys } from "@/lib/repo";

export const metadata = { title: "Ankiety" };

export default async function SurveysPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const data = await teamSurveys(ctx.teamId);
  const canWrite = ctx.role !== "viewer";
  return (
    <div className="space-y-6">
      <PageIntro title="Ankiety" text={`${data.items.length} w zespole · ${data.responses} odpowiedzi`} />
      {canWrite ? <NewSurvey aiEnabled={aiEnabled()} /> : null}
      {data.items.length ? (
        <SurveyCards
          teamId={ctx.teamId}
          items={data.items.map((survey) => ({
            id: survey.id,
            title: survey.title,
            status: survey.status,
            responses: survey.responses,
            updatedLabel: formatDate(survey.updatedAt),
          }))}
        />
      ) : (
        <EmptyState title="Lista jest pusta" text="Gdy utworzysz ankietę, pojawi się w tym miejscu." />
      )}
    </div>
  );
}
