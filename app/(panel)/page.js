import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageIntro, StatusBadge, linkButton } from "@/components/brand";
import { Icon } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { formatDate } from "@/lib/labels";
import { teamSurveys } from "@/lib/repo";
import { cardClass } from "@/lib/styles";

export const metadata = { title: "Pulpit" };

export default async function DashboardPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const data = await teamSurveys(ctx.teamId);
  return (
    <div className="space-y-6">
      <PageIntro title={`Witaj, ${ctx.user.name}`} text="Twoje ankiety, odpowiedzi i skrót do nowego badania.">
        <Link className={linkButton()} href="/ankiety">
          <Icon name="plus" />
          Nowa ankieta
        </Link>
      </PageIntro>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Ankiety" value={data.items.length} />
        <Stat label="Włączone" value={data.open} />
        <Stat label="Odpowiedzi" value={data.responses} />
      </div>
      {data.items.length ? (
        <div className="space-y-3">
          {data.items.slice(0, 6).map((survey) => (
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
        <EmptyState title="Nie masz jeszcze ankiet" text="Ułóż pierwsze badanie ręcznie albo opisz je, a AI przygotuje szkic.">
          <Link className={linkButton()} href="/ankiety"><Icon name="plus" />Utwórz ankietę</Link>
        </EmptyState>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className={cardClass}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}
