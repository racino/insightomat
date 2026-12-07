"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/brand";
import { useT } from "@/components/locale";
import { cardClass } from "@/lib/styles";

export function SurveyCards({ items }) {
  const { plural } = useT();

  return (
    <div className="space-y-3">
      {items.map((survey) => (
        <Link
          key={survey.id}
          href={`/surveys/${survey.id}`}
          className={`${cardClass} flex items-center justify-between gap-3 hover:border-accent`}
        >
          <span>
            <span className="block font-medium">{survey.title}</span>
            <span className="mt-1 block text-sm text-muted">
              {plural(survey.responses, {
                en: { one: "1 response", other: "{n} responses" },
                pl: { one: "1 odpowiedź", few: "{n} odpowiedzi", many: "{n} odpowiedzi" },
              })}{" "}
              · {survey.updatedLabel}
            </span>
          </span>
          <StatusBadge status={survey.status} />
        </Link>
      ))}
    </div>
  );
}