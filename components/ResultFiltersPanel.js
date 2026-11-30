"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/components/brand";
import { useServerSync } from "@/components/sync";
import { api, Button, Notice, TextField } from "@/components/ui";
import { cardClass } from "@/lib/styles";

function sortFilters(filters) {
  return [...filters].sort((left, right) => left.name.localeCompare(right.name, "pl") || left.surveyTitle.localeCompare(right.surveyTitle, "pl"));
}

function groupsOf(filters) {
  const map = new Map();
  for (const filter of filters) {
    if (!map.has(filter.surveyId)) {
      map.set(filter.surveyId, { surveyId: filter.surveyId, surveyTitle: filter.surveyTitle, surveyMissing: filter.surveyMissing, filters: [] });
    }
    map.get(filter.surveyId).filters.push(filter);
  }
  return [...map.values()].sort((left, right) => left.surveyTitle.localeCompare(right.surveyTitle, "pl") || left.surveyId.localeCompare(right.surveyId));
}

function rangeText(filter) {
  const source = filter.collector ? filter.collectorName || "Usunięty kolektor" : "Wszystkie";
  return `Kolektor: ${source}. Od ${filter.from || "—"} do ${filter.to || "—"}.`;
}

function FilterCard({ filter, canManage, pending, onSave, onDelete }) {
  const [name, setName] = useState(filter.name);
  useServerSync(filter.name, () => setName(filter.name));
  const busy = pending === filter.id;
  return (
    <form
      className={`${cardClass} space-y-3`}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(filter.id, name);
      }}
    >
      <TextField label="Nazwa" maxLength={80} disabled={!canManage || busy} value={name} onChange={(event) => setName(event.target.value)} />
      <p className="text-sm">{filter.description || "Bez warunków pytań."}</p>
      <p className="text-xs text-muted">{rangeText(filter)}</p>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button icon="check" type="submit" disabled={busy || pending !== "" || !name.trim()}>
            {busy ? "Zapisywanie…" : "Zapisz"}
          </Button>
          <Button
            variant="danger"
            icon="trash"
            type="button"
            disabled={pending !== ""}
            onClick={() => {
              if (window.confirm(`Usunąć filtr „${filter.name}”?`)) onDelete(filter.id);
            }}
          >
            Usuń
          </Button>
        </div>
      ) : null}
    </form>
  );
}

export function ResultFiltersPanel({ canManage, filters }) {
  const [items, setItems] = useState(filters);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  useServerSync(JSON.stringify(filters), () => setItems(filters));
  const groups = groupsOf(sortFilters(items));

  async function save(id, name) {
    setPending(id);
    setError("");
    try {
      const data = await api(`/api/settings/result-filters/${id}`, { method: "PATCH", body: { name } });
      setItems((current) => sortFilters(current.map((item) => (item.id === id ? data.filter : item))));
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function remove(id) {
    setPending(id);
    setError("");
    try {
      await api(`/api/settings/result-filters/${id}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  if (!items.length) {
    return <EmptyState title="Brak zapisanych filtrów" text="Filtr układasz na wynikach ankiety i zapisujesz go pod nazwą. Tutaj później zmienisz nazwę albo usuniesz zestaw." />;
  }

  return (
    <div className="space-y-6">
      {error ? <Notice>{error}</Notice> : null}
      {groups.map((group) => (
        <section key={group.surveyId} className="space-y-3">
          <h2 className="text-sm font-medium">
            {group.surveyMissing ? (
              group.surveyTitle
            ) : (
              <Link className="text-accent-dark hover:underline" href={`/ankiety/${group.surveyId}/wyniki`}>
                {group.surveyTitle}
              </Link>
            )}
          </h2>
          {group.filters.map((filter) => (
            <FilterCard key={filter.id} filter={filter} canManage={canManage} pending={pending} onSave={save} onDelete={remove} />
          ))}
        </section>
      ))}
    </div>
  );
}
