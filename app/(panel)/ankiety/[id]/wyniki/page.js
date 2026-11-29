import Link from "next/link";
import { redirect } from "next/navigation";
import { ResultsView } from "@/components/ResultsView";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { resultsBundle } from "@/lib/repo";
import { Icon } from "@/components/icons";
import { buttonClass, fieldClass } from "@/lib/styles";

export const metadata = { title: "Wyniki" };

export default async function ResultsPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const filters = {
    collector: typeof sp.collector === "string" ? sp.collector : "",
    from: typeof sp.from === "string" ? sp.from : "",
    to: typeof sp.to === "string" ? sp.to : "",
  };
  const bundle = await resultsBundle(ctx.teamId, id, filters);
  if (!bundle) return null;
  const query = new URLSearchParams();
  if (filters.collector) query.set("collector", filters.collector);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  const suffix = query.toString();
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4" method="get">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Kolektor</span>
          <select className={fieldClass} name="collector" defaultValue={filters.collector}>
            <option value="">Wszystkie</option>
            {bundle.collectors.map((collector) => (
              <option key={collector.id} value={collector.id}>{collector.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Od</span>
          <input className={fieldClass} type="date" name="from" defaultValue={filters.from} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Do</span>
          <input className={fieldClass} type="date" name="to" defaultValue={filters.to} />
        </label>
        <button className={buttonClass()} type="submit"><Icon name="filter" />Filtruj</button>
        <Link className={buttonClass("secondary")} href={`/ankiety/${id}/wyniki`}><Icon name="eraser" />Wyczyść</Link>
      </form>
      <div className="flex flex-wrap gap-2">
        <a className={buttonClass("secondary")} href={`/api/surveys/${id}/export?format=csv${suffix ? `&${suffix}` : ""}`}><Icon name="download" />Eksport CSV</a>
        <a className={buttonClass("secondary")} href={`/api/surveys/${id}/export?format=xlsx${suffix ? `&${suffix}` : ""}`}><Icon name="download" />Eksport XLSX</a>
      </div>
      <ResultsView
        surveyId={id}
        summary={bundle.summary}
        responses={bundle.responses}
        total={bundle.total}
        limited={bundle.limited}
        aiSummary={bundle.survey.aiSummary}
        aiEnabled={aiEnabled()}
        canWrite={ctx.role !== "viewer"}
      />
    </div>
  );
}
