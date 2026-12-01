"use client";

import { useMemo, useState } from "react";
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

function mappingSummary(mapping) {
  return BRANCH_FIELDS.filter((field) => mapping?.[field.id])
    .map((field) => `${field.label}: ${mapping[field.id]}`)
    .join(" · ");
}

function coordinates(branch) {
  if (branch.lat == null || branch.lng == null) return "—";
  const format = (value) => value.toLocaleString("pl-PL", { maximumFractionDigits: 6 });
  return `${format(branch.lat)}, ${format(branch.lng)}`;
}

export function BranchesPanel({ canManage, directory }) {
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
    if (!window.confirm("Przywrócić tę wersję oddziałów?")) return;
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
            <h2 className="text-lg font-semibold">Import CSV</h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              Wgraj plik z oddziałami. System odczyta nagłówki i kilka wierszy, a potem przypisze kolumny nazwy, adresu i współrzędnych. Poprzednie pliki zostają w historii.
            </p>
          </div>
          {canManage ? (
            <label className={buttonClass("secondary")}>
              <Icon name="upload" />
              {pending === "preview" ? "Czytam plik…" : "Wybierz CSV"}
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
            <p className="text-sm text-muted">Import i przywracanie wersji są dostępne dla właściciela.</p>
          )}
        </div>
        {preview ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm">
              <span className="font-medium">{preview.filename}</span>
              <span className="text-muted"> · {preview.rowCount} wierszy</span>
            </p>
            <p className="text-sm text-muted">
              {preview.mappingSource === "ai"
                ? "Kolumny zaproponowane automatycznie. Sprawdź przypisanie przed zapisem."
                : "Kolumny dopasowane po nagłówkach. Sprawdź przypisanie przed zapisem."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {BRANCH_FIELDS.map((field) => (
                <label key={field.id} className="block text-sm">
                  <span className="mb-1.5 block font-medium">{field.label}{field.id === "name" ? " *" : ""}</span>
                  <select className={fieldClass} value={preview.mapping?.[field.id] || ""} onChange={(event) => assignColumn(field.id, event.target.value)}>
                    <option value="">{field.id === "name" ? "Wybierz kolumnę" : "Nie przypisuj"}</option>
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
                {pending === "save" ? "Zapisuję…" : "Zapisz jako nową wersję"}
              </Button>
              <Button variant="secondary" icon="undo" disabled={Boolean(pending)} onClick={() => setPreview(null)}>
                Anuluj
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Aktywne oddziały</h2>
            <p className="mt-1 text-sm text-muted">{state.count ? `${state.count} w aktywnej wersji` : "Katalog jest pusty."}</p>
          </div>
          {state.count ? (
            <label className="block text-sm">
              <span className="sr-only">Szukaj oddziału</span>
              <input className={fieldClass} value={query} placeholder="Szukaj nazwy, ulicy lub miasta" onChange={(event) => setQuery(event.target.value)} />
            </label>
          ) : null}
        </div>
        {state.count ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="px-3 py-2 font-medium">Nazwa</th>
                  <th className="px-3 py-2 font-medium">Adres</th>
                  <th className="px-3 py-2 font-medium">Współrzędne</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((branch) => (
                  <tr key={branch.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-medium">{branch.name}</td>
                    <td className="px-3 py-2">{[branch.street, [branch.postalCode, branch.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{coordinates(branch)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {matched.length > visible.length ? <p className="mt-3 text-xs text-muted">Pokazano {visible.length} z {matched.length}.</p> : null}
            {!matched.length ? <p className="mt-3 text-sm text-muted">Żaden oddział nie pasuje do wyszukiwania.</p> : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">Tu pojawią się oddziały po imporcie CSV.</p>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold">Wersje pliku</h2>
        {state.imports?.length ? (
          <ul className="mt-4 divide-y divide-line">
            {state.imports.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">
                    Wersja {item.number}
                    {item.active ? <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-dark">Aktywna</span> : null}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {item.filename} · {item.rowCount} oddziałów · {formatDate(item.createdAt)}
                    {item.authorName ? ` · ${item.authorName}` : ""}
                  </p>
                  {mappingSummary(item.mapping) ? <p className="mt-1 text-xs text-muted">{mappingSummary(item.mapping)}</p> : null}
                </div>
                {canManage && !item.active ? (
                  <Button variant="secondary" icon="history" disabled={Boolean(pending)} onClick={() => activate(item.id)}>
                    {pending === item.id ? "Przywracam…" : "Przywróć"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">Jeszcze nie ma zapisanej wersji.</p>
        )}
      </section>
    </div>
  );
}
