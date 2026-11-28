import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageIntro, StatusBadge } from "@/components/brand";
import { NewSurvey } from "@/components/NewSurvey";
import { aiEnabled } from "@/lib/config";
import { getSession } from "@/lib/auth";
import { formatDate } from "@/lib/labels";
import { teamSurveys } from "@/lib/repo";
import { cardClass } from "@/lib/styles";

export const metadata = { title: "Ankiety" };

export default async function SurveysPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const data = await teamSurveys(ctx.teamId);
  const canWrite = ctx.role !== "viewer";
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageIntro title="Ankiety" text={`${data.items.length} w zespole · ${data.responses} odpowiedzi`} />
      {canWrite ? <NewSurvey aiEnabled={aiEnabled()} /> : null}
      {data.items.length ? (
        <div className="space-y-3">
          {data.items.map((survey) => (
            <Link key={survey.id} href={`/ankiety/${survey.id}`} className={`${cardClass} flex items-center justify-between gap-3 hover:border-accent`}>
              <span>
                <span className="block font-medium">{survey.title}</span>
                <span className="mt-1 block text-sm text-muted">
                  {survey.responses} odpowiedzi · {formatDate(survey.updatedAt)}
                </span>
              </span>
              <StatusBadge status={survey.status} />
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="Lista jest pusta" text="Gdy utworzysz ankietę, pojawi się w tym miejscu." />
      )}
    </div>
  );
}
