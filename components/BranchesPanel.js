"use client";

import { useMemo, useState } from "react";
import { useT } from "@/components/locale";
import { useServerSync } from "@/components/sync";
import { Icon } from "@/components/icons";
import { api, Button, Notice } from "@/components/ui";
import { BRANCH_FIELDS, branchMatches } from "@/lib/branchList";
import { formatDate } from "@/lib/labels";
import { buttonClass, cardClass, fieldClass } from "@/lib/styles";

function snapshot(directory) {
  return JSON.stringify({
    activeId: directory.activeId,
    count: directory.count,
    imports: (directory.imports || []).map((item) => item.id),
  });
}

function mappingSummary(mapping, t) {
  return BRANCH_FIELDS.filter((field) => mapping?.[field.id])
    .map((field) => `${field.label}: ${mapping[field.id]}`)
    .join(" · ");
}

function coordinates(branch, locale) {
  if (branch.lat == null || branch.lng == null) return "—";
  const tag = locale === "pl" ? "pl-PL" : "en-GB";
  const format = (value) => value.toLocaleString(tag, { maximumFractionDigits: 6 });
  return `${format(branch.lat)}, ${format(branch.lng)}`;
}

export function BranchesPanel({ canManage, directory }) {
  const { t, locale } = useT();
  const [state, setState] = useState(directory);
  const [preview, setPreview] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  useServerSync(snapshot(directory), () => setState(directory));

  const matched = useMemo(() => {
    const rows = state.branches || [];
    return query.trim() ? rows.filter((branch) => branchMatches(branch, query)) : rows;
  }, [state.branches, query]);
  const visible = matched.slice(0, 100);

  function assignColumn(fieldId, header) {
    setPreview((current) => {
      if (!current) return current;
      const mapping = { ...current.mapping, [fieldId]: header };
      if (header) {
        for (const field of BRANCH_FIELDS) {
          if (field.id !== fieldId && mapping[field.id] === header) mapping[field.id] = "";
        }
      }
      return { ...current, mapping };
    });
  }

  async function onFile(file) {
    if (!file) return;
    setPending("preview");
    setError("");
    try {
      const csv = await file.text();
      const data = await api("/api/settings/branches/preview", { method: "POST", body: { csv, filename: file.name } });
      setPreview({ ...data, csv });
      if (data.message) setError(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function save() {
    if (!preview) return;
    setPending("save");
    setError("");
    try {
      const data = await api("/api/settings/branches", {
        method: "POST",
        body: { csv: preview.csv, filename: preview.filename, mapping: preview.mapping },
      });
      setState(data);
      setPreview(null);
      setQuery("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function activate(id) {
    if (!window.confirm(t("Restore this branch file version?"))) return;
    setPending(id);
    setError("");
    try {
      const data = await api(`/api/settings/branches/${id}/activate`, { method: "POST" });
      setState(data);
      setQuery("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  return (
    <div className="space-y-6">
      <Notice>{error}</Notice>
      <section className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{t("Import CSV")}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              {t("Import CSV with branches. Headers and sample rows are read, then you map name, address, and coordinates columns. Previous files stay in history.")}
            </p>
          </div>
          {canManage ? (
            <label className={buttonClass("secondary")}>
              <Icon name="upload" />
              {pending === "preview" ? t("Read file…") : t("Choose CSV")}
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                disabled={Boolean(pending)}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  onFile(file);
                }}
              />
            </label>
          ) : (
            <p className="text-sm text-muted">{t("Browse owner-only import and version restore here.")}</p>
          )}
        </div>
        {preview ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm">
              <span className="font-medium">{preview.filename}</span>
              <span className="text-muted"> · {preview.rowCount} {t("rows")}</span>
            </p>
            <p className="text-sm text-muted">
              {preview.mappingSource === "ai"
                ? t("Columns suggested automatically. Check mapping before saving.")
                : t("Column matched by headers. Check mapping before saving.")}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {BRANCH_FIELDS.map((field) => (
                <label key={field.id} className="block text-sm">
                  <span className="mb-1.5 block font-medium">{t(field.label)}{field.id === "name" ? " *" : ""}</span>
                  <select className={fieldClass} value={preview.mapping?.[field.id] || ""} onChange={(event) => assignColumn(field.id, event.target.value)}>
                    <option value="">{field.id === "name" ? t("Choose a column") : t("Not assign")}</option>
                    {preview.headers.map((header) => (
                      <option key={header} value={header}>{header}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {preview.samples?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      {preview.headers.map((header) => (
                        <th key={header} className="px-3 py-2 font-medium whitespace-nowrap">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.samples.map((row, index) => (
                      <tr key={index} className="border-b border-line last:border-0">
                        {preview.headers.map((header) => (
                          <td key={header} className="max-w-48 truncate px-3 py-2">{row[header] || "—"}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button icon="check" onClick={save} disabled={Boolean(pending) || !preview.mapping?.name}>
                {pending === "save" ? t("Saving…") : t("Save as new version")}
              </Button>
              <Button variant="secondary" icon="undo" disabled={Boolean(pending)} onClick={() => setPreview(null)}>
                {t("Cancel")}
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t("Active branches")}</h2>
            <p className="mt-1 text-sm text-muted">{state.count ? t("{count} in active version", { count: state.count }) : t("Catalog is empty.")}</p>
          </div>
          {state.count ? (
            <label className="block text-sm">
              <span className="sr-only">{t("Search branch")}</span>
              <input className={fieldClass} value={query} placeholder={t("Search name, street, or city")} onChange={(event) => setQuery(event.target.value)} />
            </label>
          ) : null}
        </div>
        {state.count ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="px-3 py-2 font-medium">{t("Name")}</th>
                  <th className="px-3 py-2 font-medium">{t("Address")}</th>
                  <th className="px-3 py-2 font-medium">{t("Coordinates")}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((branch) => (
                  <tr key={branch.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-medium">{branch.name}</td>
                    <td className="px-3 py-2">{[branch.street, [branch.postalCode, branch.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{coordinates(branch, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {matched.length > visible.length ? <p className="mt-3 text-xs text-muted">{t("{shown} of {total} shown.", { shown: visible.length, total: matched.length })}</p> : null}
            {!matched.length ? <p className="mt-3 text-sm text-muted">{t("No branch matches your search.")}</p> : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">{t("After import, branches will appear here.")}</p>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold">{t("Version file history")}</h2>
        {state.imports?.length ? (
          <ul className="mt-4 divide-y divide-line">
            {state.imports.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">
                    {t("Version {number}", { number: item.number })}
                    {item.active ? <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-dark">{t("Active")}</span> : null}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {item.filename} · {t("{count} branches", { count: item.rowCount })} · {formatDate(item.createdAt, locale)}
                    {item.authorName ? ` · ${item.authorName}` : ""}
                  </p>
                  {mappingSummary(item.mapping, t) ? <p className="mt-1 text-xs text-muted">{mappingSummary(item.mapping, t)}</p> : null}
                </div>
                {canManage && !item.active ? (
                  <Button variant="secondary" icon="history" disabled={Boolean(pending)} onClick={() => activate(item.id)}>
                    {pending === item.id ? t("Restoring…") : t("Restore")}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">{t("No saved file version yet.")}</p>
        )}
      </section>
    </div>
  );
}