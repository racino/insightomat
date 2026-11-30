import Link from "next/link";
import { StatusBadge } from "@/components/brand";
import { cardClass } from "@/lib/styles";

export function SurveyCards({ items }) {
  return (
    <div className="space-y-3">
      {items.map((survey) => (
        <Link
          key={survey.id}
          href={`/ankiety/${survey.id}`}
          className={`${cardClass} flex items-center justify-between gap-3 hover:border-accent`}
        >
          <span>
            <span className="block font-medium">{survey.title}</span>
            <span className="mt-1 block text-sm text-muted">
              {survey.responses} odpowiedzi · {survey.updatedLabel}
            </span>
          </span>
          <StatusBadge status={survey.status} />
        </Link>
      ))}
    </div>
  );
}
