"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, Button, CopyButton, Notice, TextArea, TextField } from "@/components/ui";
import { COLLECTOR_LABELS, RECIPIENT_LABELS, formatDate } from "@/lib/labels";
import { cardClass, fieldClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

export function CollectorsPanel({ surveyId, collectors, canWrite, mailReady }) {
  const router = useRouter();
  const [items, setItems] = useState(collectors);
  const [emails, setEmails] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  useServerSync(JSON.stringify(collectors), () => setItems(collectors));

  function patchLocal(id, patch) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function mutate(key, path, options) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const data = await api(path, options);
      if (data.warning) setError(data.warning);
      if (data.message) setMessage(data.message);
      router.refresh();
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-4">
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      {!mailReady ? <Notice tone="info">Poczta nie jest skonfigurowana. Listy i linki działają, a wysyłka pokaże błąd konfiguracji.</Notice> : null}
      {canWrite ? (
        <div className="flex flex-wrap gap-2">
          {["link", "embed", "email"].map((type) => (
            <Button key={type} variant="secondary" disabled={Boolean(busy)} onClick={() => mutate(type, `/api/surveys/${surveyId}/collectors`, { method: "POST", body: { type } })}>
              Dodaj {COLLECTOR_LABELS[type].toLowerCase()}
            </Button>
          ))}
        </div>
      ) : null}
      {items.map((collector) => {
        const embed = `<iframe src="${collector.url}" title="Ankieta" style="width:100%;height:640px;border:0"></iframe>`;
        return (
          <article key={collector.id} className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">{COLLECTOR_LABELS[collector.type]}</p>
                <p className="mt-1 text-sm text-muted">{collector.responses} odpowiedzi</p>
              </div>
              {canWrite ? (
                <Button
                  variant="danger"
                  onClick={() => {
                    if (collector.responses) {
                      setError("Nie usuniesz kolektora, który ma już odpowiedzi. Możesz go wyłączyć.");
                      return;
                    }
                    if (window.confirm("Usunąć ten sposób zbierania?")) {
                      mutate(collector.id, `/api/surveys/${surveyId}/collectors/${collector.id}`, { method: "DELETE" });
                    }
                  }}
                >
                  Usuń
                </Button>
              ) : null}
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <TextField label="Nazwa" value={collector.name} disabled={!canWrite} maxLength={80} onChange={(event) => patchLocal(collector.id, { name: event.target.value })} />
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Stan</span>
                <select className={fieldClass} disabled={!canWrite} value={collector.status} onChange={(event) => patchLocal(collector.id, { status: event.target.value })}>
                  <option value="active">Włączone</option>
                  <option value="closed">Wyłączone</option>
                </select>
              </label>
              {canWrite ? (
                <TextField label="Hasło dostępu" value={collector.password || ""} maxLength={80} placeholder="Puste oznacza brak hasła" onChange={(event) => patchLocal(collector.id, { password: event.target.value })} />
              ) : (
                <p className="text-sm text-muted">{collector.hasPassword ? "Chronione hasłem" : "Bez hasła"}</p>
              )}
              <TextField label="Limit odpowiedzi" type="number" min="1" disabled={!canWrite} value={collector.responseLimit} placeholder="Bez limitu" onChange={(event) => patchLocal(collector.id, { responseLimit: event.target.value })} />
              <TextField label="Zamknij dnia" type="datetime-local" disabled={!canWrite} value={collector.closeAt || ""} onChange={(event) => patchLocal(collector.id, { closeAt: event.target.value })} />
            </div>
            {collector.type !== "email" ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{collector.url}</code>
                <CopyButton value={collector.url} label="Kopiuj link" />
              </div>
            ) : null}
            {collector.type === "embed" ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-medium">Kod osadzenia</p>
                <textarea className={fieldClass} readOnly rows={3} value={embed} />
                <CopyButton value={embed} label="Kopiuj kod" />
              </div>
            ) : null}
            {collector.type === "email" ? (
              <div className="mt-4 space-y-3">
                <TextField label="Temat" disabled={!canWrite} maxLength={200} value={collector.emailSubject} onChange={(event) => patchLocal(collector.id, { emailSubject: event.target.value })} />
                <TextArea label="Treść" disabled={!canWrite} rows={6} maxLength={5000} value={collector.emailBody} onChange={(event) => patchLocal(collector.id, { emailBody: event.target.value })} />
                <p className="text-xs text-muted">W treści możesz użyć {"{{ankieta}}"} i {"{{link}}"}.</p>
                {canWrite ? (
                  <div className="space-y-2">
                    <TextArea label="Odbiorcy, jeden adres w wierszu" rows={4} value={emails[collector.id] || ""} onChange={(event) => setEmails((current) => ({ ...current, [collector.id]: event.target.value }))} />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        disabled={Boolean(busy)}
                        onClick={async () => {
                          const data = await mutate(`${collector.id}-add`, `/api/surveys/${surveyId}/collectors/${collector.id}/recipients`, {
                            method: "POST",
                            body: { emails: emails[collector.id] || "" },
                          });
                          if (data) setEmails((current) => ({ ...current, [collector.id]: "" }));
                        }}
                      >
                        Dodaj adresy
                      </Button>
                      <Button
                        disabled={Boolean(busy)}
                        onClick={async () => {
                          const data = await mutate(`${collector.id}-send`, `/api/surveys/${surveyId}/collectors/${collector.id}/send`, { method: "POST", body: {} });
                          if (!data) return;
                          const failed = (data.failed || []).map((item) => `${item.email}: ${item.error}`).join(" ");
                          setMessage(`Wysłano ${data.sent}.${data.remaining ? ` Pozostało ${data.remaining}.` : ""} ${failed}`.trim());
                        }}
                      >
                        Wyślij oczekujące
                      </Button>
                    </div>
                  </div>
                ) : null}
                <ul className="divide-y divide-line">
                  {collector.recipients.length ? collector.recipients.map((recipient) => (
                    <li key={recipient.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>{recipient.email}</span>
                      <span className="text-muted">{RECIPIENT_LABELS[recipient.status]}{recipient.sentAt ? ` · ${formatDate(recipient.sentAt)}` : ""}</span>
                      {recipient.url ? <CopyButton value={recipient.url} label="Kopiuj link" /> : null}
                    </li>
                  )) : <li className="py-2 text-sm text-muted">Brak odbiorców.</li>}
                </ul>
              </div>
            ) : null}
            {canWrite ? (
              <div className="mt-4">
                <Button disabled={busy === collector.id} onClick={() => mutate(collector.id, `/api/surveys/${surveyId}/collectors/${collector.id}`, { method: "PATCH", body: collector })}>
                  {busy === collector.id ? "Zapisywanie…" : "Zapisz zbieranie"}
                </Button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
