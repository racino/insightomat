"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { api, Button, Notice } from "@/components/ui";
import { noteDraftSave } from "@/lib/draftSession";
import { buttonClass, cardClass, fieldClass } from "@/lib/styles";

const STATUS = {
  auto: "Auto",
  manual: "Ręcznie",
  stale: "Nieaktualne",
  missing: "Brak",
};

const STATUS_CLASS = {
  auto: "text-muted",
  manual: "text-accent-dark",
  stale: "text-amber-700",
  missing: "text-rose-700",
};

const GROUPS = ["Ankieta", "Wygląd", "Strony i pytania", "Komunikaty"];

export function LanguagesPanel({ surveyId, canWrite, aiEnabled }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState("info");
  const [pending, setPending] = useState("");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState({});

  useEffect(() => {
    let cancel = false;
    api(`/api/surveys/${surveyId}/languages`)
      .then((payload) => {
        if (!cancel) setData(payload);
      })
      .catch((error) => {
        if (!cancel) {
          setTone("error");
          setMessage(error.message);
        }
      });
    return () => {
      cancel = true;
    };
  }, [surveyId]);

  const names = useMemo(() => new Map((data?.languages || []).map((item) => [item.code, item.name])), [data]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const entries = data?.entries || [];
    if (!needle) return entries;
    return entries.filter((entry) => {
      const translated = Object.values(entry.values || {}).some((value) => String(value.text || "").toLowerCase().includes(needle));
      return entry.context.toLowerCase().includes(needle) || entry.source.toLowerCase().includes(needle) || translated;
    });
  }, [data, query]);

  function note(text, nextTone = "info") {
    setTone(nextTone);
    setMessage(text);
  }

  function syncDraft(payload) {
    noteDraftSave(surveyId, {
      dirty: Boolean(payload?.hasUnpublishedChanges),
      previewUrl: payload?.previewUrl || "",
    });
    return payload;
  }

  async function saveLanguages(body) {
    setPending("languages");
    try {
      const payload = syncDraft(await api(`/api/surveys/${surveyId}/languages`, { method: "PATCH", body }));
      setData(payload);
      setDrafts({});
      return payload;
    } finally {
      setPending("");
    }
  }

  async function translate(locale) {
    const payload = syncDraft(await api(`/api/surveys/${surveyId}/languages/translate`, { method: "POST", body: { locale } }));
    setData(payload);
    setDrafts({});
    return payload.translated || 0;
  }

  async function onSource(source) {
    if (!data || source === data.source) return;
    const locales = data.locales.includes(source) ? data.locales : [source, ...data.locales];
    try {
      await saveLanguages({ source, locales });
      if (source !== "pl" && aiEnabled) {
        setPending("translate");
        note("Tłumaczenie komunikatów…");
        const count = await translate(source);
        note(count ? `Przetłumaczono ${count} fraz.` : "Komunikaty są aktualne.");
      } else {
        note("Zmieniono język źródłowy.");
      }
    } catch (error) {
      note(error.message, "error");
    } finally {
      setPending("");
    }
  }

  async function toggleLocale(code, enabled) {
    if (!data) return;
    const name = names.get(code) || code;
    if (!enabled && !window.confirm(`Usunąć język ${name} i jego tłumaczenia?`)) return;
    const locales = enabled ? [...data.locales, code] : data.locales.filter((item) => item !== code);
    try {
      await saveLanguages({ source: data.source, locales });
      if (!enabled) {
        note(`Usunięto język ${name}.`);
        return;
      }
      if (!aiEnabled) {
        note(`Dodano język ${name}. Uzupełnij tłumaczenia ręcznie albo importem CSV.`);
        return;
      }
      setPending("translate");
      note(`Tłumaczenie na ${name}…`);
      const count = await translate(code);
      note(count ? `Przetłumaczono ${count} fraz na ${name}.` : `Język ${name} jest aktualny.`);
    } catch (error) {
      note(error.message, "error");
    } finally {
      setPending("");
    }
  }

  async function refill() {
    if (!data?.columns?.length) return;
    setPending("translate");
    let total = 0;
    try {
      for (const locale of data.columns) {
        note(`Tłumaczenie na ${names.get(locale) || locale}…`);
        total += await translate(locale);
      }
      note(total ? `Przetłumaczono ${total} fraz.` : "Wszystkie frazy są aktualne.");
    } catch (error) {
      try {
        setData(await api(`/api/surveys/${surveyId}/languages`));
      } catch {
        // Zostaw ostatni zapisany widok.
      }
      note(error.message, "error");
    } finally {
      setPending("");
    }
  }

  async function savePhrase(entry, locale) {
    if (!canWrite) return;
    const field = `${entry.key}:${locale}`;
    const next = drafts[field];
    const current = entry.values?.[locale]?.text || "";
    if (next == null || next === current) return;
    setPending(field);
    try {
      const payload = syncDraft(await api(`/api/surveys/${surveyId}/languages`, {
        method: "PATCH",
        body: { key: entry.key, locale, text: next },
      }));
      setData(payload);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
      note("Zapisano.");
    } catch (error) {
      note(error.message, "error");
    } finally {
      setPending("");
    }
  }

  async function onImport(file) {
    if (!file) return;
    setPending("import");
    try {
      const csv = await file.text();
      const payload = syncDraft(await api(`/api/surveys/${surveyId}/languages/import`, { method: "POST", body: { csv } }));
      setData(payload);
      setDrafts({});
      note(`Zaktualizowano ${payload.updated}, pominięto ${payload.skipped}.`, "ok");
    } catch (error) {
      note(error.message, "error");
    } finally {
      setPending("");
    }
  }

  if (!data) {
    return <p className="text-sm text-muted">{message || "Wczytywanie języków…"}</p>;
  }

  const targets = data.languages.filter((item) => item.code !== data.source);

  return (
    <div className="space-y-4">
      <section className={cardClass}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Język źródłowy</span>
            <select className={`${fieldClass} w-auto!`} disabled={!canWrite || Boolean(pending)} value={data.source} onChange={(event) => onSource(event.target.value)}>
              {data.languages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted">Język, w którym piszesz ankietę.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {canWrite ? (
              <Button variant="secondary" icon="sparkles" disabled={!data.columns.length || Boolean(pending)} onClick={refill}>
                {pending === "translate" ? "Tłumaczenie…" : "Przetłumacz brakujące i nieaktualne"}
              </Button>
            ) : null}
            <a className={buttonClass("secondary")} href={`/api/surveys/${surveyId}/languages/export`}>
              <Icon name="download" />
              Eksportuj CSV
            </a>
            {canWrite ? (
              <label className={buttonClass("secondary")}>
                <Icon name="upload" />
                Importuj CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  disabled={Boolean(pending)}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    onImport(file);
                  }}
                />
              </label>
            ) : null}
          </div>
        </div>
        <fieldset className="mt-4" disabled={!canWrite || Boolean(pending)}>
          <legend className="text-sm font-medium">Dodatkowe języki</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {targets.map((item) => {
              const checked = data.locales.includes(item.code);
              return (
                <label key={item.code} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${checked ? "border-accent bg-accent-soft" : "border-line"}`}>
                  <input type="checkbox" checked={checked} onChange={(event) => toggleLocale(item.code, event.target.checked)} />
                  {item.name}
                </label>
              );
            })}
          </div>
        </fieldset>
        {!aiEnabled ? <p className="mt-3 text-sm text-muted">Brak klucza AI. Języki można uzupełnić ręcznie albo plikiem CSV.</p> : null}
        {data.source !== "pl" ? (
          <p className="mt-3 text-sm text-muted">Kolumna języka źródłowego dotyczy stałych komunikatów. Treść ankiety zostaje w języku, w którym ją piszesz.</p>
        ) : null}
      </section>
      {data.hasUnpublishedChanges ? (
        <Notice tone="info">Te tłumaczenia zobaczą respondenci po publikacji.</Notice>
      ) : null}
      <Notice tone={tone}>{message}</Notice>
      <div className="flex items-center justify-between gap-3">
        <input className={`${fieldClass} max-w-sm`} value={query} placeholder="Szukaj frazy" onChange={(event) => setQuery(event.target.value)} />
        <p className="text-xs text-muted">{visible.length} fraz</p>
      </div>
      <div className="max-h-[70vh] overflow-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-line text-left">
              <th className="px-3 py-2 font-medium">Tekst źródłowy</th>
              {data.columns.map((code) => (
                <th key={code} className="px-3 py-2 font-medium">
                  {names.get(code) || code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((group) => {
              const rows = visible.filter((entry) => entry.group === group);
              if (!rows.length) return null;
              return (
                <GroupRows
                  key={group}
                  group={group}
                  rows={rows}
                  columns={data.columns}
                  canWrite={canWrite}
                  pending={pending}
                  drafts={drafts}
                  setDrafts={setDrafts}
                  onBlur={savePhrase}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GroupRows({ group, rows, columns, canWrite, pending, drafts, setDrafts, onBlur }) {
  return (
    <>
      <tr>
        <td colSpan={columns.length + 1} className="bg-paper px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
          {group}
        </td>
      </tr>
      {rows.map((entry) => (
        <tr key={entry.key} className="border-t border-line align-top">
          <td className="px-3 py-3">
            <p className="text-xs text-muted">{entry.context}</p>
            <p className="mt-1 whitespace-pre-wrap">{entry.source}</p>
          </td>
          {columns.map((code) => {
            const value = entry.values?.[code];
            if (!value) {
              return (
                <td key={code} className="px-3 py-3 text-muted">
                  —
                </td>
              );
            }
            const field = `${entry.key}:${code}`;
            return (
              <td key={code} className="px-3 py-3">
                <textarea
                  className={fieldClass}
                  rows={2}
                  disabled={!canWrite || Boolean(pending)}
                  value={drafts[field] ?? value.text}
                  onChange={(event) => setDrafts((prev) => ({ ...prev, [field]: event.target.value }))}
                  onBlur={() => onBlur(entry, code)}
                />
                <p className={`mt-1 text-xs ${STATUS_CLASS[value.status] || "text-muted"}`}>{STATUS[value.status] || value.status}</p>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
