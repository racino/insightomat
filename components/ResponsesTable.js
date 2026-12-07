"use client";

import Link from "next/link";
import { useT } from "@/components/locale";
import { Icon } from "@/components/icons";
import { withQuery, writeFilters } from "@/lib/resultFilter";
import { buttonClass, cardClass } from "@/lib/styles";

function filterQuery(filters, page) {
  return writeFilters({ ...filters, saved: "" }, { page });
}

function responsesHref(surveyId, filters, page) {
  return withQuery(`/surveys/${surveyId}/results`, filters, { page });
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
  const { t } = useT();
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
        <p className="text-sm text-muted">{total ? t("{from}–{to} of {total}", { from, to, total }) : ""}</p>
        <div className="flex flex-wrap gap-2">
          <a className={buttonClass("secondary")} href={`${exportBase}?format=csv${exportSuffix ? `&${exportSuffix}` : ""}`}>
            <Icon name="download" />
            {t("Export CSV")}
          </a>
          <a className={buttonClass("secondary")} href={`${exportBase}?format=xlsx${exportSuffix ? `&${exportSuffix}` : ""}`}>
            <Icon name="download" />
            {t("Export XLSX")}
          </a>
        </div>
      </div>
      {total > 10000 ? <p className="mt-2 text-xs text-muted">{t("Export covers the 10,000 newest responses.")}</p> : null}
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
                  {t("No answers for this filter.")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <PageLink href={responsesHref(surveyId, filters, page - 1)} icon="arrow-left" disabled={page <= 1}>
            {t("Previous page")}
          </PageLink>
          <PageLink href={responsesHref(surveyId, filters, page + 1)} icon="arrow-right" disabled={page >= pages}>
            {t("Next page")}
          </PageLink>
        </div>
      ) : null}
    </section>
  );
}