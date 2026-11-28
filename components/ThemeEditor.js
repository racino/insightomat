"use client";

import { useEffect, useRef, useState } from "react";
import { SurveyRunner } from "@/components/SurveyRunner";
import { api, Button } from "@/components/ui";
import { useServerSync } from "@/components/sync";
import { noteDraftSave } from "@/lib/draftSession";
import { colorsFromPreset, PRESETS, resolveTheme } from "@/lib/theme";
import { fieldClass } from "@/lib/styles";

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

export function ThemeEditor({ survey, canWrite }) {
  const [theme, setTheme] = useState(() => resolveTheme(survey.theme));
  const [message, setMessage] = useState("");
  const skipSave = useRef(true);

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
        </div>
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
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Logo (adres URL)</span>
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
        {!canWrite ? <p className="text-sm text-muted">Obserwator może oglądać wygląd, bez zapisywania zmian.</p> : null}
      </section>
      <SurveyRunner survey={{ title: survey.title, description: survey.description, theme, pages: samplePages }} mode="preview" embedded />
    </div>
  );
}
