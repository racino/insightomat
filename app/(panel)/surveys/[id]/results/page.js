import { redirect } from "next/navigation";
import { ResponsesTable } from "@/components/ResponsesTable";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { nodeAccess } from "@/lib/library";
import { withQuery } from "@/lib/resultFilter";
import { responsePage, resultFilters, resultPage } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Responses tab") };
}

function responsesHref(id, filters, page) {
  return withQuery(`/surveys/${id}/results`, filters, { page });
}

export default async function ResponsesPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  if ((await nodeAccess(ctx, "survey", id)) === "none") return null;
  const filters = resultFilters(sp);
  const requested = resultPage(sp.page);
  const table = await responsePage(ctx.teamId, id, filters, requested);
  if (table.page !== requested) redirect(responsesHref(id, filters, table.page));
  return <ResponsesTable surveyId={id} filters={filters} table={table} />;
}