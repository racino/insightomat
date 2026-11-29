"use client";

import { useEffect, useRef, useState } from "react";
import { api, Button, CopyButton, Notice, SelectField, TextArea, TextField } from "@/components/ui";
import { RECIPIENT_LABELS, formatDate } from "@/lib/labels";

const MAX_FILE_BYTES = 100_000_000;
const PAGE_SIZE = 50;

const STATUS_FILTERS = [
  ["", "Wszystkie"],
  ["pending", "Oczekuje"],
  ["sent", "Wysłano"],
  ["opened", "Otwarto"],
  ["completed", "Wypełniono"],
  ["not_completed", "Nie wypełniono"],
];

function attributeLine(attributes) {
  const entries = Object.entries(attributes || {}).filter(([, value]) => String(value || "").trim());
  if (!entries.length) return "—";
  return entries.map(([key, value]) => `${key}: ${value}`).join(" · ");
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

export function RecipientList({ surveyId, collectorId, attributeKeys = [], canWrite, accountEmail = "", onChanged }) {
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
  const [testEmail, setTestEmail] = useState(accountEmail);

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
        body: { filename: file.name, contentBase64 },
      });
      const payload = { filename: file.name, contentBase64, preview };
      if (preview.existingContacts || preview.alreadyOnCollector) setPendingFile(payload);
      else {
        const imported = await api(`/api/surveys/${surveyId}/collectors/${collectorId}/recipients/import`, {
          method: "POST",
          body: { filename: file.name, contentBase64, duplicates: "skip" },
        });
        setMessage(imported.message || "Zaimportowano kontakty.");
        refresh();
      }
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
      duplicates,
    });
    if (imported) setPendingFile(null);
  }

  const items = data.items || [];
  const total = data.total || 0;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = total ? (page - 1) * PAGE_SIZE + items.length : 0;
  const filtered = Boolean(q || status || (attribute && value));

  return (
    <div className="space-y-3">
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      {canWrite ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
              {busy === "preview" ? "Sprawdzanie pliku…" : "Importuj CSV lub Excel"}
            </Button>
            <input ref={fileRef} type="file" accept=".csv,.xls,.xlsx,text/csv" className="hidden" onChange={onFile} />
            <p className="text-xs text-muted">Pierwsza kolumna to e-mail, pierwszy wiersz to nazwy atrybutów. Do 100 000 wierszy, 60 atrybutów i 100 MB.</p>
          </div>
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
            <Button
              variant="secondary"
              icon="mail"
              disabled={Boolean(busy) || !data.remindable}
              onClick={() => run("remind", `/api/surveys/${surveyId}/collectors/${collectorId}/reminders`, {})}
            >
              {`Wyślij przypomnienia${data.remindable ? ` (${data.remindable})` : ""}`}
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-64 flex-1">
              <TextField
                label="Test na adres"
                type="email"
                value={testEmail}
                disabled={Boolean(busy)}
                onChange={(event) => setTestEmail(event.target.value)}
              />
            </div>
            <Button
              variant="secondary"
              icon="mail"
              disabled={Boolean(busy)}
              onClick={() => run("test", `/api/surveys/${surveyId}/collectors/${collectorId}/send/test`, { email: testEmail.trim() })}
            >
              {busy === "test" ? "Wysyłanie…" : "Wyślij test"}
            </Button>
          </div>
          <p className="text-xs text-muted">Domyślnie adres tego konta. Test wysyła opublikowaną wersję i nie zmienia statusu listy.</p>
        </div>
      ) : null}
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
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left">
              <th className="px-2 py-2 font-medium">E-mail</th>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 font-medium">Wysłano</th>
              <th className="px-2 py-2 font-medium">Wypełniono</th>
              <th className="px-2 py-2 font-medium">Przypomnienia</th>
              <th className="px-2 py-2 font-medium">Atrybuty</th>
              <th className="px-2 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {items.length ? items.map((recipient) => (
              <tr key={recipient.id} className="border-b border-line align-top">
                <td className="px-2 py-2">{recipient.email}</td>
                <td className="px-2 py-2 text-muted">{RECIPIENT_LABELS[recipient.status] || recipient.status}</td>
                <td className="px-2 py-2 text-muted">{formatDate(recipient.sentAt)}</td>
                <td className="px-2 py-2 text-muted">{formatDate(recipient.completedAt)}</td>
                <td className="px-2 py-2 text-muted">{recipient.reminderCount ? `${recipient.reminderCount} · ${formatDate(recipient.lastRemindedAt)}` : "—"}</td>
                <td className="px-2 py-2">{attributeLine(recipient.attributes)}</td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap gap-2">
                    {canWrite && recipient.status === "pending" ? (
                      <Button
                        variant="secondary"
                        icon="send"
                        disabled={Boolean(busy)}
                        onClick={() => run(`send:${recipient.email}`, `/api/surveys/${surveyId}/collectors/${collectorId}/send`, { email: recipient.email })}
                      >
                        {busy === `send:${recipient.email}` ? "Wysyłanie…" : "Wyślij"}
                      </Button>
                    ) : null}
                    {canWrite && (recipient.status === "sent" || recipient.status === "opened") ? (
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
                  </div>
                </td>
              </tr>
            )) : (
              <tr>
                <td className="px-2 py-3 text-muted" colSpan={7}>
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
