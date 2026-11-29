"use client";

import { useEffect, useRef, useState } from "react";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { SurveyRunner } from "@/components/SurveyRunner";
import { Icon } from "@/components/icons";
import { api, Button } from "@/components/ui";
import { useServerSync } from "@/components/sync";
import { noteDraftSave } from "@/lib/draftSession";
import { colorsFromPreset, PRESETS, resolveTheme } from "@/lib/theme";
import { buttonClass, fieldClass } from "@/lib/styles";

const samplePages = [
  {
    id: "podglad",
    title: "Strona przykładowa",
    description: "",
    questions: [
      {
        id: "przyklad",
        type: "single",
        title: "Jak oceniasz ten wygląd?",
        description: "To tylko podgląd. Odpowiedź nie zostanie zapisana.",
        required: false,
        options: [
          { id: "a", label: "Jest czytelny" },
          { id: "b", label: "Zmienię kolory" },
        ],
        logic: [],
      },
    ],
  },
];

export function ThemeEditor({ survey, canWrite, aiEnabled = false, branches = [] }) {
  const [theme, setTheme] = useState(() => resolveTheme(survey.theme));
  const [hasLogo, setHasLogo] = useState(Boolean(survey.hasLogo));
  const [logoFileUrl, setLogoFileUrl] = useState(survey.logoFileUrl || "");
  const [logoVersion, setLogoVersion] = useState(survey.logoVersion || 0);
  const [message, setMessage] = useState("");
  const [picking, setPicking] = useState(false);
  const skipSave = useRef(true);
  const logoSrc = surveyLogoSrc({
    hasLogo,
    logoFileUrl,
    logoUrl: resolveTheme(theme).logoUrl,
    version: logoVersion,
  });

  useServerSync(JSON.stringify(survey.theme || {}), () => {
    skipSave.current = true;
    setTheme(resolveTheme(survey.theme));
  });

  useEffect(() => {
    if (!canWrite) return undefined;
    if (skipSave.current) {
      skipSave.current = false;
      return undefined;
    }
    setMessage("Zapisywanie…");
    const timer = setTimeout(async () => {
      try {
        const data = await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: { theme } });
        noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
        setMessage("Zapisano");
      } catch (error) {
        setMessage(error.message);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [theme, canWrite, survey.id]);

  function setPreset(preset) {
    setTheme((current) => ({ ...current, preset, ...colorsFromPreset(preset) }));
  }

  async function pickFromLogo() {
    setPicking(true);
    setMessage("Dobieranie kolorów…");
    try {
      const data = await api(`/api/surveys/${survey.id}/ai/theme`, { method: "POST" });
      if (![data.primary, data.background, data.text, data.card].every((color) => /^#[0-9a-f]{6}$/.test(String(color || "")))) {
        throw new Error("AI zwróciło nieprawidłowy kolor");
      }
      setTheme((current) => ({
        ...current,
        preset: "logo",
        primary: data.primary,
        background: data.background,
        text: data.text,
        card: data.card,
      }));
      setMessage("Zapisano");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPicking(false);
    }
  }

  async function onLogoFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !canWrite) return;
    if (file.size > 1_000_000) {
      setMessage("Logo może mieć najwyżej 1 MB");
      return;
    }
    if (file.type && !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      setMessage("Dozwolone formaty: PNG, JPEG, WebP i GIF");
      return;
    }
    setMessage("Wgrywanie logo…");
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/surveys/${survey.id}/logo`, { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Nie udało się dodać logo");
      setHasLogo(Boolean(data.hasLogo));
      setLogoFileUrl(data.logoFileUrl || "");
      setLogoVersion(data.logoVersion || Date.now());
      noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
      setMessage("Zapisano");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function removeLogo() {
    setMessage("Usuwanie logo…");
    try {
      const data = await api(`/api/surveys/${survey.id}/logo`, { method: "DELETE" });
      setHasLogo(Boolean(data.hasLogo));
      setLogoFileUrl(data.logoFileUrl || "");
      setLogoVersion(data.logoVersion || Date.now());
      noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
      setTheme((current) => (current.logoUrl ? { ...current, logoUrl: "" } : current));
      setMessage("Zapisano");
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="space-y-5 rounded-2xl border border-line bg-card p-5">
        <div>
          <h2 className="text-lg font-semibold">Motyw</h2>
          <p className="mt-1 text-sm text-muted" aria-live="polite">
            {message === "Zapisano" ? "Wygląd zapisany" : message || "Wybierz gotowy motyw albo ustaw własne kolory."}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(PRESETS).map(([id, preset]) => (
            <button
              key={id}
              type="button"
              disabled={!canWrite}
              onClick={() => setPreset(id)}
              className={`rounded-xl border p-3 text-left text-sm ${theme.preset === id ? "border-accent ring-2 ring-accent" : "border-line"}`}
            >
              <span className="mb-2 flex gap-1">
                <span className="h-4 w-4 rounded-full" style={{ background: preset.primary }} />
                <span className="h-4 w-4 rounded-full border border-line" style={{ background: preset.background }} />
              </span>
              {preset.label}
            </button>
          ))}
          {hasLogo ? (
            <button
              type="button"
              disabled={!canWrite || !aiEnabled || picking}
              onClick={pickFromLogo}
              className={`rounded-xl border p-3 text-left text-sm ${theme.preset === "logo" ? "border-accent ring-2 ring-accent" : "border-line"}`}
            >
              <span className="mb-2 flex gap-1">
                <span className="h-4 w-4 rounded-full" style={{ background: theme.preset === "logo" ? theme.primary : "#0f766e" }} />
                <span className="h-4 w-4 rounded-full border border-line" style={{ background: theme.preset === "logo" ? theme.background : "#f4f7f8" }} />
              </span>
              {picking ? "Dobieranie…" : "Pobierz z logo"}
            </button>
          ) : null}
        </div>
        {hasLogo && !aiEnabled ? <p className="text-sm text-muted">Brak klucza OPENAI_API_KEY. Dobieranie kolorów z logo jest wyłączone.</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["primary", "Kolor akcentu"],
            ["background", "Tło"],
            ["text", "Tekst"],
            ["card", "Karta"],
          ].map(([key, label]) => (
            <label key={key} className="block text-sm">
              <span className="mb-1.5 block font-medium">{label}</span>
              <input
                type="color"
                disabled={!canWrite}
                className="h-10 w-full cursor-pointer rounded-lg border border-line bg-card"
                value={theme[key]}
                onChange={(event) => setTheme((current) => ({ ...current, preset: "custom", [key]: event.target.value }))}
              />
            </label>
          ))}
        </div>
        <div className="block text-sm">
          <span className="mb-1.5 block font-medium">Logo</span>
          {logoSrc ? <SurveyLogo src={logoSrc} /> : <p className="mb-3 text-xs text-muted">Brak logo. Wgraj plik albo podaj adres.</p>}
          <div className="flex flex-wrap gap-2">
            <label className={buttonClass("secondary", canWrite ? "cursor-pointer" : "pointer-events-none opacity-50")}>
              <Icon name="upload" />
              Dodaj logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                disabled={!canWrite}
                onChange={onLogoFile}
              />
            </label>
            {logoSrc ? (
              <Button variant="ghost" icon="trash" disabled={!canWrite} onClick={removeLogo}>
                Usuń
              </Button>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-muted">PNG, JPEG, WebP lub GIF, do 1 MB. Wgrany plik ma pierwszeństwo przed adresem.</p>
        </div>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Adres logo</span>
          <input className={fieldClass} disabled={!canWrite} value={theme.logoUrl || ""} placeholder="https://" onChange={(event) => setTheme((current) => ({ ...current, logoUrl: event.target.value }))} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Krój</span>
          <select className={fieldClass} disabled={!canWrite} value={theme.font} onChange={(event) => setTheme((current) => ({ ...current, font: event.target.value }))}>
            <option value="sans">Bezszeryfowy</option>
            <option value="serif">Szeryfowy</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Tekst przycisku</span>
          <input className={fieldClass} disabled={!canWrite} maxLength={40} value={theme.buttonText} onChange={(event) => setTheme((current) => ({ ...current, buttonText: event.target.value }))} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Tytuł podziękowania</span>
          <input className={fieldClass} disabled={!canWrite} maxLength={120} value={theme.thankYouTitle} onChange={(event) => setTheme((current) => ({ ...current, thankYouTitle: event.target.value }))} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Treść podziękowania</span>
          <textarea className={fieldClass} disabled={!canWrite} rows={3} maxLength={500} value={theme.thankYouText} onChange={(event) => setTheme((current) => ({ ...current, thankYouText: event.target.value }))} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Tytuł screen-outu</span>
          <input className={fieldClass} disabled={!canWrite} maxLength={120} value={theme.screenOutTitle} onChange={(event) => setTheme((current) => ({ ...current, screenOutTitle: event.target.value }))} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Treść screen-outu</span>
          <textarea className={fieldClass} disabled={!canWrite} rows={3} maxLength={500} value={theme.screenOutText} onChange={(event) => setTheme((current) => ({ ...current, screenOutText: event.target.value }))} />
        </label>
        {!canWrite ? <p className="text-sm text-muted">Obserwator może oglądać wygląd, bez zapisywania zmian.</p> : null}
      </section>
      <SurveyRunner
        survey={{ id: survey.id, title: survey.title, description: survey.description, theme, pages: samplePages, hasLogo, logoFileUrl, logoVersion }}
        mode="preview"
        embedded
        branches={branches}
      />
    </div>
  );
}
