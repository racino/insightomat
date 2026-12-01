"use client";

import { useEffect, useRef, useState } from "react";
import { api, Button, CopyButton, Notice, SelectField, TextArea, TextField } from "@/components/ui";
import { RECIPIENT_LABELS, formatDate } from "@/lib/labels";
import { fieldClass } from "@/lib/styles";

const MAX_FILE_BYTES = 100_000_000;
const PAGE_SIZE = 50;

const STATUS_FILTERS = [
  ["", "Wszystkie"],
  ["pending", "Nie wysłano"],
  ["sent", "Wysłano"],
  ["rejected", "Odrzucono"],
  ["started", "Rozpoczęto"],
  ["completed", "Ukończono"],
  ["unfinished", "Nie ukończono"],
  ["opened", "Otwarto"],
];

function columnKey(header) {
  return String(header || "").replace(/[.$]/g, "").replace(/[{}]/g, "").trim().replace(/\s+/g, " ").slice(0, 40);
}

function attributeEntries(attributes) {
  return Object.entries(attributes || {}).filter(([, value]) => String(value || "").trim());
}

function attributeLine(attributes) {
  const entries = attributeEntries(attributes);
  if (!entries.length) return "—";
  return entries.map(([key, value]) => `${key}: ${value}`).join(" · ");
}

function InlineValue({ value, label, disabled, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const skip = useRef(false);

  useEffect(() => setDraft(value), [value]);

  function commit() {
    if (skip.current) {
      skip.current = false;
      return;
    }
    setEditing(false);
    const next = draft.trim();
    if (next !== String(value || "").trim()) onSave(next);
  }

  if (!editing) {
    return (
      <button type="button" className="max-w-full truncate rounded px-1 text-left hover:bg-paper" onClick={() => setEditing(true)} disabled={disabled}>
        {value || "—"}
      </button>
    );
  }

  return (
    <input
      autoFocus
      aria-label={label}
      className={fieldClass}
      value={draft}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          skip.current = true;
          setDraft(value);
          setEditing(false);
        }
      }}
    />
  );
}

function AttributeCell({ attributes, canWrite, disabled, onSave }) {
  const rootRef = useRef(null);
  const timer = useRef(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const entries = attributeEntries(attributes);
  const line = attributeLine(attributes);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!pinned) return undefined;
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) {
        setPinned(false);
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [pinned]);

  function arm() {
    window.clearTimeout(timer.current);
    if (open || pinned || !entries.length) return;
    timer.current = window.setTimeout(() => setOpen(true), 2000);
  }

  function release(event) {
    window.clearTimeout(timer.current);
    if (pinned) return;
    if (event.currentTarget.contains(document.activeElement)) return;
    setOpen(false);
  }

  function toggle() {
    window.clearTimeout(timer.current);
    if (!entries.length) return;
    if (pinned) {
      setPinned(false);
      setOpen(false);
      return;
    }
    setPinned(true);
    setOpen(true);
  }

  return (
    <div ref={rootRef} className="w-48" onMouseEnter={arm} onMouseLeave={release}>
      <button type="button" className="block w-full truncate text-left" onClick={toggle}>
        {line}
      </button>
      {open && entries.length ? (
        <div className="mt-2 space-y-1">
          {entries.map(([key, value]) => (
            <div key={key} className="grid grid-cols-[minmax(0,40%)_minmax(0,60%)] items-center gap-1 text-xs">
              <span className="truncate text-muted" title={key}>{key}</span>
              {canWrite ? (
                <InlineValue label={key} value={value} disabled={disabled} onSave={(next) => onSave(key, next)} />
              ) : (
                <span className="truncate">{value}</span>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || "");
      const comma = value.indexOf(",");
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reject(new Error("Nie udało się odczytać pliku"));
    reader.readAsDataURL(file);
  });
}

export function RecipientList({ surveyId, collectorId, attributeKeys = [], canWrite, canSend = true, followups = [], onChanged }) {
  const fileRef = useRef(null);
  const [emails, setEmails] = useState("");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [attribute, setAttribute] = useState("");
  const [valueInput, setValueInput] = useState("");
  const [value, setValue] = useState("");
  const [cursor, setCursor] = useState("");
  const [history, setHistory] = useState([]);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, remindable: 0, nextCursor: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [reload, setReload] = useState(0);
  const [pendingFile, setPendingFile] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [followWave, setFollowWave] = useState("1");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState([]);
  const pageBox = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setQ(qInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [qInput]);

  useEffect(() => {
    const timer = setTimeout(() => setValue(valueInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [valueInput]);

  useEffect(() => {
    setCursor("");
    setHistory([]);
    setPage(1);
  }, [q, status, attribute, value]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (status) params.set("status", status);
        if (attribute && value) {
          params.set("attribute", attribute);
          params.set("value", value);
        }
        if (cursor) params.set("after", cursor);
        params.set("limit", String(PAGE_SIZE));
        const next = await api(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients?${params}`);
        if (!cancelled) setData(next);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [surveyId, collectorId, q, status, attribute, value, cursor, reload]);

  function refresh() {
    setReload((current) => current + 1);
    onChanged?.();
  }

  async function run(key, path, body) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const result = await api(path, { method: "POST", body });
      if (result.message) setMessage(result.message);
      else if (typeof result.sent === "number") {
        const failed = (result.failed || []).map((item) => `${item.email}: ${item.error}`).join(" ");
        setMessage(`Wysłano ${result.sent}.${result.remaining ? ` Pozostało ${result.remaining}.` : ""} ${failed}`.trim());
      }
      refresh();
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("Plik jest za duży. Limit to 100 MB.");
      return;
    }
    setBusy("preview");
    setError("");
    setMessage("");
    setPendingFile(null);
    try {
      const contentBase64 = await readFile(file);
      const preview = await api(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients/import/preview`, {
        method: "POST",
        body: { filename: file.name, contentBase64, inspect: true },
      });
      const keys = {};
      for (const column of preview.columns || []) {
        if (column.index === preview.suggestedEmailColumn) continue;
        const key = columnKey(column.header);
        if (key && !["email", "e-mail", "mail"].includes(key.toLowerCase())) keys[column.index] = key;
      }
      setSheet({
        filename: file.name,
        contentBase64,
        columns: preview.columns || [],
        sampleRows: preview.sampleRows || [],
        emailColumn: preview.suggestedEmailColumn || 0,
        keys,
        rowCount: preview.rowCount || 0,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  function sheetMapping() {
    if (!sheet) return null;
    return {
      emailColumn: Number(sheet.emailColumn),
      attributes: sheet.columns
        .filter((column) => column.index !== Number(sheet.emailColumn) && sheet.keys[column.index])
        .map((column) => ({ column: column.index, key: sheet.keys[column.index] })),
    };
  }

  async function checkSheet() {
    if (!sheet) return;
    setBusy("map");
    setError("");
    try {
      const preview = await api(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients/import/preview`, {
        method: "POST",
        body: { filename: sheet.filename, contentBase64: sheet.contentBase64, mapping: sheetMapping() },
      });
      setPendingFile({ filename: sheet.filename, contentBase64: sheet.contentBase64, mapping: sheetMapping(), preview });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function confirmImport(duplicates) {
    if (!pendingFile) return;
    const imported = await run("import", `/api/surveys/${surveyId}/collectors/${collectorId}/recipients/import`, {
      filename: pendingFile.filename,
      contentBase64: pendingFile.contentBase64,
      mapping: pendingFile.mapping,
      duplicates,
    });
    if (imported) {
      setPendingFile(null);
      setSheet(null);
    }
  }

  const items = data.items || [];
  const total = data.total || 0;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = total ? (page - 1) * PAGE_SIZE + items.length : 0;
  const filtered = Boolean(q || status || (attribute && value));
  const visibleIds = items.map((item) => item.id);
  const selectedOnPage = visibleIds.filter((id) => selected.includes(id));
  const allOnPage = visibleIds.length > 0 && selectedOnPage.length === visibleIds.length;
  const columns = canWrite ? 9 : 8;

  useEffect(() => {
    if (pageBox.current) pageBox.current.indeterminate = selectedOnPage.length > 0 && !allOnPage;
  }, [selectedOnPage.length, allOnPage]);

  function togglePage() {
    setSelected((current) => (
      allOnPage
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])]
    ));
  }

  function toggleOne(id) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function saveRecipient(recipient, patch) {
    setBusy(`save:${recipient.id}`);
    setError("");
    setMessage("");
    try {
      await api(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients/${recipient.id}`, { method: "PATCH", body: patch });
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function removeIds(ids) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const label = unique.length === 1 ? "ten kontakt" : `${unique.length} kontaktów`;
    if (!window.confirm(`Usunąć ${label} z tej listy?`)) return;
    setBusy("remove");
    setError("");
    setMessage("");
    try {
      const result = await api(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients/remove`, { method: "POST", body: { ids: unique } });
      if (result.message) setMessage(result.message);
      setSelected((current) => current.filter((id) => !unique.includes(id)));
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      {canWrite ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" icon="upload" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
              {busy === "preview" ? "Sprawdzanie pliku…" : "Importuj CSV lub Excel"}
            </Button>
            <input ref={fileRef} type="file" accept=".csv,.xls,.xlsx,text/csv" className="hidden" onChange={onFile} />
            <p className="text-xs text-muted">Pierwszy wiersz to nazwy kolumn. Wskaż e-mail, a pozostałe kolumny zapisz jako atrybuty. Do 100 000 wierszy i 100 MB.</p>
          </div>
          {sheet && !pendingFile ? (
            <div className="space-y-3 rounded-xl border border-line p-3">
              <p className="text-sm">Plik ma {sheet.rowCount} wierszy. Wybierz kolumnę e-mail i nazwy atrybutów.</p>
              <SelectField label="Kolumna e-mail" value={String(sheet.emailColumn)} onChange={(event) => setSheet((current) => ({ ...current, emailColumn: Number(event.target.value) }))}>
                {sheet.columns.map((column) => <option key={column.index} value={column.index}>{column.header}</option>)}
              </SelectField>
              <div className="grid gap-2 md:grid-cols-2">
                {sheet.columns.filter((column) => column.index !== Number(sheet.emailColumn)).map((column) => (
                  <TextField
                    key={column.index}
                    label={column.header}
                    value={sheet.keys[column.index] || ""}
                    placeholder="Pomiń"
                    maxLength={40}
                    onChange={(event) => setSheet((current) => ({ ...current, keys: { ...current.keys, [column.index]: event.target.value } }))}
                  />
                ))}
              </div>
              {sheet.sampleRows.length ? (
                <p className="text-xs text-muted">Próbka: {sheet.sampleRows[0].join(" · ")}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button icon="check" disabled={Boolean(busy)} onClick={checkSheet}>{busy === "map" ? "Sprawdzanie…" : "Sprawdź adresy"}</Button>
                <Button variant="ghost" icon="x" disabled={Boolean(busy)} onClick={() => setSheet(null)}>Anuluj</Button>
              </div>
            </div>
          ) : null}
          {pendingFile ? (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <p className="text-sm">
                Plik ma {pendingFile.preview.total} adresów. Nowych kontaktów: {pendingFile.preview.newContacts}. Już w bazie: {pendingFile.preview.existingContacts}. Już na tej liście: {pendingFile.preview.alreadyOnCollector}.
                {pendingFile.preview.invalid ? ` Niepoprawnych: ${pendingFile.preview.invalid}.` : ""}
              </p>
              {pendingFile.preview.headers?.length ? <p className="text-xs text-muted">Atrybuty: {pendingFile.preview.headers.join(", ")}</p> : null}
              <p className="text-sm font-medium">Zaktualizować atrybuty osób, które już są w bazie, danymi z pliku?</p>
              <p className="text-xs text-muted">Osoby spoza tej listy zostaną dopisane. Status wypełnienia się nie zmienia.</p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={Boolean(busy)} onClick={() => confirmImport("update")}>{busy === "import" ? "Importowanie…" : "Zaktualizuj atrybuty"}</Button>
                <Button variant="secondary" disabled={Boolean(busy)} onClick={() => confirmImport("skip")}>Zostaw dotychczasowe</Button>
                <Button variant="ghost" disabled={Boolean(busy)} onClick={() => setPendingFile(null)}>Anuluj</Button>
              </div>
            </div>
          ) : null}
          <TextArea label="Odbiorcy, jeden adres w wierszu" rows={4} value={emails} onChange={(event) => setEmails(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon="plus"
              disabled={Boolean(busy)}
              onClick={async () => {
                const result = await run("add", `/api/surveys/${surveyId}/collectors/${collectorId}/recipients`, { emails });
                if (result) setEmails("");
              }}
            >
              Dodaj adresy
            </Button>
            {canSend ? (
              <>
                <Button
                  icon="send"
                  disabled={Boolean(busy)}
                  onClick={() => run("send", `/api/surveys/${surveyId}/collectors/${collectorId}/send`, {})}
                >
                  Wyślij oczekujące
                </Button>
                <Button
                  variant="secondary"
                  icon="send"
                  disabled={Boolean(busy)}
                  onClick={() => run("send-one", `/api/surveys/${surveyId}/collectors/${collectorId}/send`, { single: true })}
                >
                  {busy === "send-one" ? "Wysyłanie…" : "Wyślij jedną"}
                </Button>
                {followups.length ? (
                  <>
                    <SelectField label="Follow-up" value={followWave} onChange={(event) => setFollowWave(event.target.value)}>
                      {followups.map((item, index) => <option key={item.id || index} value={String(index + 1)}>{item.subject || `Follow-up ${index + 1}`}</option>)}
                    </SelectField>
                    <Button
                      variant="secondary"
                      icon="mail"
                      disabled={Boolean(busy)}
                      onClick={() => {
                        if (!window.confirm(`Wysłać follow-up do osób z filtra (${total})? Ukończone i odrzucone zostaną pominięte.`)) return;
                        run("follow", `/api/surveys/${surveyId}/collectors/${collectorId}/followups`, {
                          wave: Number(followWave),
                          status,
                          q,
                          attribute,
                          value,
                        });
                      }}
                    >
                      {busy === "follow" ? "Ustawianie…" : "Wyślij follow-up do filtra"}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    icon="mail"
                    disabled={Boolean(busy) || !data.remindable}
                    onClick={() => run("remind", `/api/surveys/${surveyId}/collectors/${collectorId}/reminders`, {})}
                  >
                    {`Wyślij przypomnienia${data.remindable ? ` (${data.remindable})` : ""}`}
                  </Button>
                )}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        {canWrite && selected.length ? (
          <Button variant="danger" icon="trash" disabled={Boolean(busy)} onClick={() => removeIds(selected)}>
            {busy === "remove" ? "Usuwanie…" : "Usuń"}
          </Button>
        ) : <span />}
        <Button variant="secondary" icon="search" aria-expanded={searchOpen} onClick={() => setSearchOpen((open) => !open)}>Szukaj</Button>
      </div>
      {searchOpen ? (
        <div className="grid gap-3 md:grid-cols-2">
          <TextField label="Szukaj" placeholder="E-mail albo wartość atrybutu" value={qInput} onChange={(event) => setQInput(event.target.value)} />
          <SelectField label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {STATUS_FILTERS.map(([id, label]) => <option key={id || "all"} value={id}>{label}</option>)}
          </SelectField>
          <SelectField
            label="Atrybut"
            value={attribute}
            onChange={(event) => {
              setAttribute(event.target.value);
              setValueInput("");
              setValue("");
            }}
          >
            <option value="">Dowolny</option>
            {attributeKeys.map((key) => <option key={key} value={key}>{key}</option>)}
          </SelectField>
          <TextField label="Wartość atrybutu" disabled={!attribute} value={valueInput} onChange={(event) => setValueInput(event.target.value)} />
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              {canWrite ? (
                <th className="w-8 px-2 py-2">
                  <input ref={pageBox} type="checkbox" aria-label="Zaznacz widoczne" checked={allOnPage} onChange={togglePage} disabled={!items.length || Boolean(busy)} />
                </th>
              ) : null}
              <th className="px-2 py-2 font-medium">E-mail</th>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 font-medium">Wysłano</th>
              <th className="px-2 py-2 font-medium">Rozpoczęto</th>
              <th className="px-2 py-2 font-medium">Ukończono</th>
              <th className="px-2 py-2 font-medium">Przypomnienia</th>
              <th className="px-2 py-2 font-medium">Atrybuty</th>
              <th className="px-2 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {items.length ? items.map((recipient) => (
              <tr key={recipient.id} className="border-b border-line align-top">
                {canWrite ? (
                  <td className="px-2 py-2">
                    <input type="checkbox" aria-label={`Zaznacz ${recipient.email}`} checked={selected.includes(recipient.id)} onChange={() => toggleOne(recipient.id)} disabled={Boolean(busy)} />
                  </td>
                ) : null}
                <td className="px-2 py-2">
                  {canWrite ? (
                    <InlineValue
                      label="E-mail"
                      value={recipient.email}
                      disabled={Boolean(busy)}
                      onSave={(email) => saveRecipient(recipient, { email })}
                    />
                  ) : recipient.email}
                </td>
                <td className="px-2 py-2 text-muted">{RECIPIENT_LABELS[recipient.status] || recipient.status}{recipient.rejectReason ? ` · ${recipient.rejectReason}` : ""}</td>
                <td className="px-2 py-2 text-muted">{formatDate(recipient.sentAt)}</td>
                <td className="px-2 py-2 text-muted">{formatDate(recipient.startedAt)}</td>
                <td className="px-2 py-2 text-muted">{formatDate(recipient.completedAt)}</td>
                <td className="px-2 py-2 text-muted">{recipient.reminderCount ? `${recipient.reminderCount} · ${formatDate(recipient.lastRemindedAt)}` : "—"}</td>
                <td className="px-2 py-2">
                  <AttributeCell
                    attributes={recipient.attributes}
                    canWrite={canWrite}
                    disabled={Boolean(busy)}
                    onSave={(key, next) => {
                      const attributes = { ...recipient.attributes };
                      if (next) attributes[key] = next;
                      else delete attributes[key];
                      saveRecipient(recipient, { attributes });
                    }}
                  />
                </td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap gap-2">
                    {canSend && canWrite && recipient.status === "pending" ? (
                      <Button
                        variant="secondary"
                        icon="send"
                        disabled={Boolean(busy)}
                        onClick={() => run(`send:${recipient.email}`, `/api/surveys/${surveyId}/collectors/${collectorId}/send`, { email: recipient.email })}
                      >
                        {busy === `send:${recipient.email}` ? "Wysyłanie…" : "Wyślij"}
                      </Button>
                    ) : null}
                    {canSend && canWrite && (recipient.status === "sent" || recipient.status === "opened" || recipient.status === "started") && !followups.length ? (
                      <Button
                        variant="secondary"
                        icon="mail"
                        disabled={Boolean(busy)}
                        onClick={() => run(`remind:${recipient.email}`, `/api/surveys/${surveyId}/collectors/${collectorId}/reminders`, { email: recipient.email })}
                      >
                        {busy === `remind:${recipient.email}` ? "Wysyłanie…" : "Przypomnij"}
                      </Button>
                    ) : null}
                    {recipient.url ? <CopyButton value={recipient.url} label="Kopiuj link" /> : null}
                    {canWrite ? (
                      <Button variant="ghost" icon="trash" aria-label={`Usuń ${recipient.email}`} disabled={Boolean(busy)} onClick={() => removeIds([recipient.id])} />
                    ) : null}
                  </div>
                </td>
              </tr>
            )) : (
              <tr>
                <td className="px-2 py-3 text-muted" colSpan={columns}>
                  {loading ? "Szukam…" : filtered ? "Nic nie pasuje do szukania." : "Brak odbiorców."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">{total ? `${from}–${to} z ${total}` : ""}</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            icon="arrow-left"
            disabled={!history.length || Boolean(busy)}
            onClick={() => {
              const previous = history[history.length - 1] || "";
              setHistory((current) => current.slice(0, -1));
              setPage((current) => Math.max(1, current - 1));
              setCursor(previous);
            }}
          >
            Wstecz
          </Button>
          <Button
            variant="secondary"
            icon="arrow-right"
            disabled={!data.nextCursor || Boolean(busy)}
            onClick={() => {
              setHistory((current) => [...current, cursor]);
              setPage((current) => current + 1);
              setCursor(data.nextCursor);
            }}
          >
            Dalej
          </Button>
        </div>
      </div>
    </div>
  );
}
