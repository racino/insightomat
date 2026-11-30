import Link from "next/link";
import { Icon } from "@/components/icons";
import { buttonClass, cardClass } from "@/lib/styles";

function filterQuery(filters, page) {
  const query = new URLSearchParams();
  if (filters.collector) query.set("collector", filters.collector);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (page > 1) query.set("page", String(page));
  return query;
}

function responsesHref(surveyId, filters, page) {
  const suffix = filterQuery(filters, page).toString();
  return `/ankiety/${surveyId}/wyniki${suffix ? `?${suffix}` : ""}`;
}

function PageLink({ href, icon, children, disabled }) {
  const className = buttonClass("secondary", disabled ? "pointer-events-none opacity-50" : "");
  if (disabled) {
    return (
      <span className={className} aria-disabled="true">
        <Icon name={icon} />
        {children}
      </span>
    );
  }
  return (
    <Link className={className} href={href}>
      <Icon name={icon} />
      {children}
    </Link>
  );
}

export function ResponsesTable({ surveyId, filters, table }) {
  const { columns, rows, total, page, pageSize, pages } = table;
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = total ? Math.min(page * pageSize, total) : 0;
  const exportQuery = filterQuery(filters, 1);
  exportQuery.delete("page");
  const exportSuffix = exportQuery.toString();
  const exportBase = `/api/surveys/${surveyId}/export`;

  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{from}–{to} z {total}</p>
        <div className="flex flex-wrap gap-2">
          <a className={buttonClass("secondary")} href={`${exportBase}?format=csv${exportSuffix ? `&${exportSuffix}` : ""}`}>
            <Icon name="download" />
            Eksport CSV
          </a>
          <a className={buttonClass("secondary")} href={`${exportBase}?format=xlsx${exportSuffix ? `&${exportSuffix}` : ""}`}>
            <Icon name="download" />
            Eksport XLSX
          </a>
        </div>
      </div>
      {total > 10000 ? <p className="mt-2 text-xs text-muted">Eksport obejmuje 10 000 najnowszych wypełnień.</p> : null}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              {columns.map((column, index) => (
                <th key={`${column}-${index}`} className="whitespace-nowrap px-3 py-2 font-medium">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? rows.map((row) => (
              <tr key={row.id} className="border-b border-line align-top">
                {row.cells.map((cell, index) => (
                  <td key={`${row.id}-${index}`} className="max-w-xs break-words px-3 py-2 whitespace-pre-wrap">
                    {cell === "" ? "—" : cell}
                  </td>
                ))}
              </tr>
            )) : (
              <tr>
                <td className="px-3 py-3 text-muted" colSpan={Math.max(columns.length, 1)}>
                  Brak wypełnień dla tego filtra.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <PageLink href={responsesHref(surveyId, filters, page - 1)} icon="arrow-left" disabled={page <= 1}>
            Poprzednia
          </PageLink>
          <PageLink href={responsesHref(surveyId, filters, page + 1)} icon="arrow-right" disabled={page >= pages}>
            Następna
          </PageLink>
        </div>
      ) : null}
    </section>
  );
}
