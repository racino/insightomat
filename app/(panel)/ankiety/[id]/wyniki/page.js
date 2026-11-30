import { redirect } from "next/navigation";
import { ResponsesTable } from "@/components/ResponsesTable";
import { getSession } from "@/lib/auth";
import { responsePage, resultFilters, resultPage } from "@/lib/repo";

export const metadata = { title: "Wypełnienia" };

function responsesHref(id, filters, page) {
  const query = new URLSearchParams();
  if (filters.collector) query.set("collector", filters.collector);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return `/ankiety/${id}/wyniki${suffix ? `?${suffix}` : ""}`;
}

export default async function ResponsesPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const filters = resultFilters(sp);
  const requested = resultPage(sp.page);
  const table = await responsePage(ctx.teamId, id, filters, requested);
  if (!table) return null;
  if (table.page !== requested) redirect(responsesHref(id, filters, table.page));
  return <ResponsesTable surveyId={id} filters={filters} table={table} />;
}
