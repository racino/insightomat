"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MailingEditor } from "@/components/MailingEditor";
import { api, Button, CopyButton, Notice, SelectField, TextArea, TextField } from "@/components/ui";
import { COLLECTOR_LABELS, RECIPIENT_LABELS, formatDate } from "@/lib/labels";
import { cardClass, fieldClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";
import { widgetCalls, widgetSnippet } from "@/lib/widget";

const WIDGET_POSITIONS = [
  ["bottom-right", "Prawy dolny róg"],
  ["bottom-left", "Lewy dolny róg"],
  ["top-right", "Prawy górny róg"],
  ["top-left", "Lewy górny róg"],
  ["center", "Środek"],
];

const WIDGET_TRIGGERS = [
  ["manual", "Tylko z kodu"],
  ["delay", "Po czasie na stronie"],
  ["scroll", "Po scrollu"],
  ["click", "Po kliknięciu"],
  ["page", "Po wejściu na stronę"],
];

const COLLECTOR_TYPES = ["link", "email", "widget", "embed"];

function settingsOf(collector) {
  const body = {
    name: collector.name,
    status: collector.status,
    password: collector.password || "",
    responseLimit: collector.responseLimit,
    closeAt: collector.closeAt || "",
  };
  if (collector.type === "widget") body.widget = collector.widget;
  if (collector.type === "link") body.subdomain = collector.subdomain || "";
  return body;
}

export function CollectorsPanel({ surveyId, surveyTitle, collectors, canWrite, mailReady }) {
  const router = useRouter();
  const [items, setItems] = useState(collectors);
  const [emails, setEmails] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [tab, setTab] = useState("link");
  useServerSync(JSON.stringify(collectors), () => setItems(collectors));
  const visible = items.filter((item) => item.type === tab);

  function patchLocal(id, patch) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function patchWidget(id, patch) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, widget: { ...item.widget, ...patch } } : item)));
  }

  function previewWidget(collector) {
    setError("");
    const script = document.createElement("script");
    script.src = `${collector.scriptUrl}?t=${Date.now()}`;
    script.async = true;
    script.onload = () => {
      if (window.Webankieta && typeof window.Webankieta.show === "function") window.Webankieta.show(collector.slug);
      else setError("Nie udało się uruchomić widgetu.");
    };
    script.onerror = () => setError("Nie udało się wczytać skryptu widgetu.");
    document.body.appendChild(script);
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
      <nav className="flex gap-1 overflow-auto border-b border-line">
        {COLLECTOR_TYPES.map((type) => {
          const count = items.filter((item) => item.type === type).length;
          const active = tab === type;
          return (
            <button
              key={type}
              type="button"
              onClick={() => setTab(type)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
            >
              {COLLECTOR_LABELS[type]}
              {count > 0 ? (
                <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-medium ${active ? "bg-accent text-white" : "bg-paper text-muted"}`}>
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
      {tab === "email" && !mailReady ? <Notice tone="info">Poczta nie jest skonfigurowana. Listy i linki działają, a wysyłka pokaże błąd konfiguracji.</Notice> : null}
      {canWrite ? (
        <Button disabled={Boolean(busy)} onClick={() => mutate(tab, `/api/surveys/${surveyId}/collectors`, { method: "POST", body: { type: tab } })}>
          Dodaj
        </Button>
      ) : null}
      {visible.length ? null : <p className="text-sm text-muted">Brak kolektorów tego typu.</p>}
      {visible.map((collector) => {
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
              {collector.type === "link" ? (
                <label className="block text-sm md:col-span-2">
                  <span className="mb-1.5 block font-medium text-ink">Adres</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      className={fieldClass}
                      disabled={!canWrite}
                      maxLength={32}
                      placeholder="nazwa"
                      value={collector.subdomain || ""}
                      onChange={(event) => patchLocal(collector.id, { subdomain: event.target.value.toLowerCase() })}
                    />
                    <span className="shrink-0 text-sm text-muted">.insightomat.com</span>
                  </span>
                  <span className="mt-1 block text-xs text-muted">Zapis chwilę trwa, bo powstaje certyfikat. Puste pole zdejmuje adres.</span>
                </label>
              ) : null}
            </div>
            {collector.type !== "email" ? (
              <div className="mt-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{collector.url}</code>
                  <CopyButton value={collector.url} label="Kopiuj link" />
                </div>
                {collector.type === "link" && collector.subdomain ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{collector.classicUrl}</code>
                    <CopyButton value={collector.classicUrl} label="Kopiuj link techniczny" />
                  </div>
                ) : null}
              </div>
            ) : null}
            {collector.type === "embed" ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-medium">Kod iframe</p>
                <textarea className={fieldClass} readOnly rows={3} value={embed} />
                <CopyButton value={embed} label="Kopiuj kod" />
              </div>
            ) : null}
            {collector.type === "widget" && collector.widget ? (
              <div className="mt-4 space-y-3">
                <TextArea label="Tekst ekranu startowego" disabled={!canWrite} rows={4} maxLength={2000} value={collector.widget.text} onChange={(event) => patchWidget(collector.id, { text: event.target.value })} />
                <div className="grid gap-3 md:grid-cols-2">
                  <TextField label="Etykieta przycisku" disabled={!canWrite} maxLength={40} value={collector.widget.button} onChange={(event) => patchWidget(collector.id, { button: event.target.value })} />
                  <SelectField label="Otwarcie ankiety" disabled={!canWrite} value={collector.widget.openMode} onChange={(event) => patchWidget(collector.id, { openMode: event.target.value })}>
                    <option value="overlay">W oknie na stronie</option>
                    <option value="window">W nowym oknie</option>
                  </SelectField>
                  <TextField label="Szerokość (px)" type="number" min="280" max="960" disabled={!canWrite} value={collector.widget.width} onChange={(event) => patchWidget(collector.id, { width: event.target.value })} />
                  <TextField label="Wysokość (px)" type="number" min="320" max="900" disabled={!canWrite} value={collector.widget.height} onChange={(event) => patchWidget(collector.id, { height: event.target.value })} />
                  <SelectField label="Pozycja" disabled={!canWrite} value={collector.widget.position} onChange={(event) => patchWidget(collector.id, { position: event.target.value })}>
                    {WIDGET_POSITIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </SelectField>
                  <SelectField label="Trigger" disabled={!canWrite} value={collector.widget.trigger} onChange={(event) => patchWidget(collector.id, { trigger: event.target.value })}>
                    {WIDGET_TRIGGERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </SelectField>
                  {collector.widget.trigger === "delay" ? (
                    <TextField label="Sekundy na stronie" type="number" min="0" max="3600" disabled={!canWrite} value={collector.widget.delay} onChange={(event) => patchWidget(collector.id, { delay: event.target.value })} />
                  ) : null}
                  {collector.widget.trigger === "scroll" ? (
                    <>
                      <TextField label="Próg scrolla" type="number" min="1" max={collector.widget.scrollUnit === "px" ? "20000" : "100"} disabled={!canWrite} value={collector.widget.scroll} onChange={(event) => patchWidget(collector.id, { scroll: event.target.value })} />
                      <SelectField
                        label="Jednostka scrolla"
                        disabled={!canWrite}
                        value={collector.widget.scrollUnit}
                        onChange={(event) => {
                          const scrollUnit = event.target.value;
                          const scroll = scrollUnit === "percent" && Number(collector.widget.scroll) > 100 ? 50 : collector.widget.scroll;
                          patchWidget(collector.id, { scrollUnit, scroll });
                        }}
                      >
                        <option value="percent">Procent strony</option>
                        <option value="px">Piksele</option>
                      </SelectField>
                    </>
                  ) : null}
                  {collector.widget.trigger === "click" ? (
                    <TextField label="Selektor CSS" disabled={!canWrite} maxLength={200} placeholder="#opinia" value={collector.widget.selector} onChange={(event) => patchWidget(collector.id, { selector: event.target.value })} />
                  ) : null}
                  {collector.widget.trigger === "page" || collector.widget.trigger === "delay" || collector.widget.trigger === "scroll" || collector.widget.trigger === "click" ? (
                    <TextField
                      label={collector.widget.trigger === "page" ? "Adres zawiera" : "Tylko gdy adres zawiera"}
                      disabled={!canWrite}
                      maxLength={300}
                      placeholder="/cennik"
                      value={collector.widget.page}
                      onChange={(event) => patchWidget(collector.id, { page: event.target.value })}
                    />
                  ) : null}
                  {collector.widget.trigger !== "manual" ? (
                    <SelectField label="Częstotliwość" disabled={!canWrite} value={collector.widget.frequency} onChange={(event) => patchWidget(collector.id, { frequency: event.target.value })}>
                      <option value="always">Przy każdej wizycie</option>
                      <option value="session">Raz na sesję</option>
                      <option value="once">Raz na przeglądarkę</option>
                    </SelectField>
                  ) : null}
                </div>
                <p className="text-xs text-muted">Pusty tekst i okno na stronie pokazują ankietę od razu. Nowe okno otwiera się po kliknięciu, bo przeglądarka blokuje je bez gestu. Wypróbuj używa zapisanych ustawień.</p>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Kod skryptu</p>
                  <textarea className={fieldClass} readOnly rows={8} value={widgetSnippet(collector.scriptUrl)} />
                  <CopyButton value={widgetSnippet(collector.scriptUrl)} label="Kopiuj kod" />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Wywołanie z kodu strony</p>
                  <textarea className={fieldClass} readOnly rows={2} value={widgetCalls(collector.slug)} />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton value={widgetCalls(collector.slug)} label="Kopiuj wywołanie" />
                    <Button variant="secondary" onClick={() => previewWidget(collector)}>Wypróbuj</Button>
                  </div>
                </div>
              </div>
            ) : null}
            {collector.type === "email" ? (
              <div className="mt-4 space-y-3">
                <MailingEditor surveyId={surveyId} surveyTitle={surveyTitle} collector={collector} canWrite={canWrite} />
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
                <Button disabled={busy === collector.id} onClick={() => mutate(collector.id, `/api/surveys/${surveyId}/collectors/${collector.id}`, { method: "PATCH", body: settingsOf(collector) })}>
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
