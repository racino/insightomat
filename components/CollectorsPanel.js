"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CountPill } from "@/components/brand";
import { useT } from "@/components/locale";
import { CampaignPanel } from "@/components/CampaignPanel";
import { Icon } from "@/components/icons";
import { api, Button, CopyButton, Notice, SelectField, TextArea, TextField } from "@/components/ui";
import { COLLECTOR_LABELS } from "@/lib/labels";
import { buttonClass, cardClass, fieldClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";
import { widgetCalls, widgetSnippet } from "@/lib/widget";

const WIDGET_POSITIONS = [
  ["bottom-right", "Bottom right"],
  ["bottom-left", "Bottom left"],
  ["top-right", "Top right"],
  ["top-left", "Top left"],
  ["center", "Center"],
];

const WIDGET_TRIGGERS = [
  ["manual", "Only from code"],
  ["delay", "After time on page"],
  ["scroll", "After scroll"],
  ["click", "On click"],
  ["page", "After page load"],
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

export function CollectorsPanel({ surveyId, surveyTitle, collectors, canWrite, mailReady, attributeKeys = [], accountEmail = "", pages = [], theme = null, captchaReady = false, initialCampaign = "", initialView = "", emailLimitMessage = "" }) {
  const { t, plural } = useT();
  const router = useRouter();
  const [items, setItems] = useState(collectors);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [tab, setTab] = useState(initialCampaign ? "email" : "link");
  useEffect(() => {
    if (initialCampaign) setTab("email");
  }, [initialCampaign]);
  const [advanced, setAdvanced] = useState(() => new Set());
  useServerSync(JSON.stringify(collectors), () => setItems(collectors));
  const visible = items.filter((item) => item.type === tab);

  function toggleAdvanced(id) {
    setAdvanced((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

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
      else setError(t("Could not start the widget."));
    };
    script.onerror = () => setError(t("Could not load the widget script."));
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
              {t(COLLECTOR_LABELS[type])}
              <CountPill count={count} active={active} />
            </button>
          );
        })}
      </nav>
      {tab === "email" ? (
        <CampaignPanel
          surveyId={surveyId}
          surveyTitle={surveyTitle}
          collectors={items.filter((item) => item.type === "email")}
          canWrite={canWrite}
          mailReady={mailReady}
          attributeKeys={attributeKeys}
          accountEmail={accountEmail}
          pages={pages}
          theme={theme}
          captchaReady={captchaReady}
          initialCampaign={initialCampaign}
          initialView={initialView}
          emailLimitMessage={emailLimitMessage}
        />
      ) : null}
      {canWrite && tab !== "link" && tab !== "email" ? (
        <Button icon="plus" disabled={Boolean(busy)} onClick={() => mutate(tab, `/api/surveys/${surveyId}/collectors`, { method: "POST", body: { type: tab } })}>
          {t("Add")}
        </Button>
      ) : null}
      {tab === "email" || visible.length ? null : <p className="text-sm text-muted">{t("No collectors of this type.")}</p>}
      {(tab === "email" ? [] : visible).map((collector) => {
        const embed = `<iframe src="${collector.url}" title={t("Survey")} style="width:100%;height:640px;border:0"></iframe>`;
        const linkAdvanced = collector.type === "link";
        const settingsFields = (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <TextField label={t("Name")} value={collector.name} disabled={!canWrite} maxLength={80} onChange={(event) => patchLocal(collector.id, { name: event.target.value })} />
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">{t("State")}</span>
              <select className={fieldClass} disabled={!canWrite} value={collector.status} onChange={(event) => patchLocal(collector.id, { status: event.target.value })}>
                <option value="active">{t("On")}</option>
                <option value="closed">{t("Off")}</option>
              </select>
            </label>
            {canWrite ? (
              <TextField label={t("Access password")} value={collector.password || ""} maxLength={80} placeholder={t("Empty password means no password")} onChange={(event) => patchLocal(collector.id, { password: event.target.value })} />
            ) : (
              <p className="text-sm text-muted">{collector.hasPassword ? t("Password protected") : t("No password")}</p>
            )}
            <TextField label={t("Limit responses")} type="number" min="1" disabled={!canWrite} value={collector.responseLimit} placeholder={t("No limit")} onChange={(event) => patchLocal(collector.id, { responseLimit: event.target.value })} />
            <TextField label={t("Close on")} type="datetime-local" disabled={!canWrite} value={collector.closeAt || ""} onChange={(event) => patchLocal(collector.id, { closeAt: event.target.value })} />
            {collector.type === "link" ? (
              <label className="block text-sm md:col-span-2">
                <span className="mb-1.5 block font-medium text-ink">{t("Survey URL")}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    className={fieldClass}
                    disabled={!canWrite}
                    maxLength={32}
                    placeholder={t("URL slug")}
                    value={collector.subdomain || ""}
                    onChange={(event) => patchLocal(collector.id, { subdomain: event.target.value.toLowerCase() })}
                  />
                  <span className="shrink-0 text-sm text-muted">.insightomat.com</span>
                </span>
                <span className="mt-1 block text-xs text-muted">{t("URL slug hint")}</span>
              </label>
            ) : null}
          </div>
        );
        const saveButton = canWrite ? (
          <div className="mt-4">
            <Button icon="check" disabled={busy === collector.id} onClick={() => mutate(collector.id, `/api/surveys/${surveyId}/collectors/${collector.id}`, { method: "PATCH", body: settingsOf(collector) })}>
              {busy === collector.id ? t("Saving…") : t("Save")}
            </Button>
          </div>
        ) : null;
        return (
          <article key={collector.id} className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">{t(COLLECTOR_LABELS[collector.type])}</p>
                <p className="mt-1 text-sm text-muted">{plural(collector.responses, { en: { one: "{n} response", other: "{n} responses" }, pl: { one: "{n} odpowiedź", few: "{n} odpowiedzi", many: "{n} odpowiedzi" } })}</p>
              </div>
              {canWrite ? (
                <Button
                  variant="danger"
                  icon="trash"
                  onClick={() => {
                    if (collector.responses) {
                      setError(t("You cannot delete a collector that already has responses. You can turn it off."));
                      return;
                    }
                    if (window.confirm(t("Remove collector?"))) {
                      mutate(collector.id, `/api/surveys/${surveyId}/collectors/${collector.id}`, { method: "DELETE" });
                    }
                  }}
                >
                  {t("Remove")}
                </Button>
              ) : null}
            </div>
            {linkAdvanced ? null : settingsFields}
            {collector.type !== "email" ? (
              <div className="mt-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{collector.url}</code>
                  <CopyButton value={collector.url} label={t("Copy link")} />
                  <a className={buttonClass("secondary")} href={collector.url} target="_blank" rel="noreferrer">
                    <Icon name="external" />
                    {t("Open")}
                  </a>
                  {linkAdvanced ? (
                    <button
                      type="button"
                      aria-expanded={advanced.has(collector.id)}
                      className={buttonClass("secondary")}
                      onClick={() => toggleAdvanced(collector.id)}
                    >
                      <Icon name="chevron-down" className={`h-4 w-4 transition ${advanced.has(collector.id) ? "rotate-180" : ""}`} />
                      {t("Advanced")}
                    </button>
                  ) : null}
                </div>
                {collector.type === "link" && collector.subdomain ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{collector.classicUrl}</code>
                    <CopyButton value={collector.classicUrl} label={t("Copy technical link")} />
                    <a className={buttonClass("secondary")} href={collector.classicUrl} target="_blank" rel="noreferrer">
                      <Icon name="external" />
                      {t("Open")}
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
            {collector.type === "embed" ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm font-medium">{t("Survey iframe code")}</p>
                <textarea className={fieldClass} readOnly rows={3} value={embed} />
                <CopyButton value={embed} label={t("Copy code")} />
              </div>
            ) : null}
            {collector.type === "widget" && collector.widget ? (
              <div className="mt-4 space-y-3">
                <TextArea label={t("Start screen text")} disabled={!canWrite} rows={4} maxLength={2000} value={collector.widget.text} onChange={(event) => patchWidget(collector.id, { text: event.target.value })} />
                <div className="grid gap-3 md:grid-cols-2">
                  <TextField label={t("Tagline for button")} disabled={!canWrite} maxLength={40} value={collector.widget.button} onChange={(event) => patchWidget(collector.id, { button: event.target.value })} />
                  <SelectField label={t("Open survey")} disabled={!canWrite} value={collector.widget.openMode} onChange={(event) => patchWidget(collector.id, { openMode: event.target.value })}>
                    <option value="overlay">{t("In an on-page overlay")}</option>
                    <option value="window">{t("In a new window")}</option>
                  </SelectField>
                  <TextField label={t("Width (px)")} type="number" min="280" max="960" disabled={!canWrite} value={collector.widget.width} onChange={(event) => patchWidget(collector.id, { width: event.target.value })} />
                  <TextField label={t("Height (px)")} type="number" min="320" max="900" disabled={!canWrite} value={collector.widget.height} onChange={(event) => patchWidget(collector.id, { height: event.target.value })} />
                  <SelectField label={t("Position")} disabled={!canWrite} value={collector.widget.position} onChange={(event) => patchWidget(collector.id, { position: event.target.value })}>
                    {WIDGET_POSITIONS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                  </SelectField>
                  <SelectField label="Trigger" disabled={!canWrite} value={collector.widget.trigger} onChange={(event) => patchWidget(collector.id, { trigger: event.target.value })}>
                    {WIDGET_TRIGGERS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                  </SelectField>
                  {collector.widget.trigger === "delay" ? (
                    <TextField label={t("Seconds on page")} type="number" min="0" max="3600" disabled={!canWrite} value={collector.widget.delay} onChange={(event) => patchWidget(collector.id, { delay: event.target.value })} />
                  ) : null}
                  {collector.widget.trigger === "scroll" ? (
                    <>
                      <TextField label={t("Scroll threshold")} type="number" min="1" max={collector.widget.scrollUnit === "px" ? "20000" : "100"} disabled={!canWrite} value={collector.widget.scroll} onChange={(event) => patchWidget(collector.id, { scroll: event.target.value })} />
                      <SelectField
                        label={t("Scroll unit")}
                        disabled={!canWrite}
                        value={collector.widget.scrollUnit}
                        onChange={(event) => {
                          const scrollUnit = event.target.value;
                          const scroll = scrollUnit === "percent" && Number(collector.widget.scroll) > 100 ? 50 : collector.widget.scroll;
                          patchWidget(collector.id, { scrollUnit, scroll });
                        }}
                      >
                        <option value="percent">{t("Percent of page")}</option>
                        <option value="px">{t("Pixels")}</option>
                      </SelectField>
                    </>
                  ) : null}
                  {collector.widget.trigger === "click" ? (
                    <TextField label={t("CSS selector")} disabled={!canWrite} maxLength={200} placeholder="#opinia" value={collector.widget.selector} onChange={(event) => patchWidget(collector.id, { selector: event.target.value })} />
                  ) : null}
                  {collector.widget.trigger === "page" || collector.widget.trigger === "delay" || collector.widget.trigger === "scroll" || collector.widget.trigger === "click" ? (
                    <TextField
                      label={collector.widget.trigger === "page" ? t("Page contains") : t("Only when URL contains")}
                      disabled={!canWrite}
                      maxLength={300}
                      placeholder="/cennik"
                      value={collector.widget.page}
                      onChange={(event) => patchWidget(collector.id, { page: event.target.value })}
                    />
                  ) : null}
                  {collector.widget.trigger !== "manual" ? (
                    <SelectField label={t("Frequency")} disabled={!canWrite} value={collector.widget.frequency} onChange={(event) => patchWidget(collector.id, { frequency: event.target.value })}>
                      <option value="always">{t("On every visit")}</option>
                      <option value="session">{t("Once per session")}</option>
                      <option value="once">{t("Once per browser")}</option>
                    </SelectField>
                  ) : null}
                </div>
                <p className="text-xs text-muted">{t("Try it uses saved settings. Empty text with on-page overlay shows the survey immediately. A new window opens on click because the browser blocks it without a gesture.")}</p>
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t("Survey script code")}</p>
                  <textarea className={fieldClass} readOnly rows={8} value={widgetSnippet(collector.scriptUrl)} />
                  <CopyButton value={widgetSnippet(collector.scriptUrl)} label={t("Copy code")} />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t("From code call")}</p>
                  <textarea className={fieldClass} readOnly rows={2} value={widgetCalls(collector.slug)} />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton value={widgetCalls(collector.slug)} label={t("Copy page call")} />
                    <Button variant="secondary" icon="eye" onClick={() => previewWidget(collector)}>{t("Try it")}</Button>
                  </div>
                </div>
              </div>
            ) : null}
            {linkAdvanced ? (
              advanced.has(collector.id) ? (
                <>
                  {settingsFields}
                  {saveButton}
                </>
              ) : null
            ) : saveButton}
          </article>
        );
      })}
      {canWrite && tab === "link" ? (
        <Button icon="plus" disabled={Boolean(busy)} onClick={() => mutate(tab, `/api/surveys/${surveyId}/collectors`, { method: "POST", body: { type: tab } })}>
          {t("Add another collector")}
        </Button>
      ) : null}
    </div>
  );
}
