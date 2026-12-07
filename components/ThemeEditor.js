"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/components/locale";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { SurveyRunner } from "@/components/SurveyRunner";
import { Icon } from "@/components/icons";
import { TokenField } from "@/components/VariableInsert";
import { api, Button } from "@/components/ui";
import { useServerSync } from "@/components/sync";
import { noteDraftSave } from "@/lib/draftSession";
import { colorsFromPreset, PRESETS, resolveTheme } from "@/lib/theme";
import { buttonClass, fieldClass } from "@/lib/styles";

const PRESET_LABELS = {
  Jasny: "Light",
  Ciemny: "Dark",
  Marka: "Brand",
  Miękki: "Soft",
};

const samplePages = [
  {
    id: "preview",
    title: "Sample page",
    description: "",
    questions: [
      {
        id: "sample",
        type: "single",
        title: "How does this design look?",
        description: "Preview only. Your answer will not be saved.",
        required: false,
        options: [
          { id: "a", label: "It is readable" },
          { id: "b", label: "I will change the colors" },
        ],
        logic: [],
      },
    ],
  },
];

export function ThemeEditor({ survey, canWrite, aiEnabled = false, branches = [], attributeKeys = [] }) {
  const { t } = useT();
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
  const statusLine = useMemo(() => {
    if (message === t("Saved")) return t("Theme saved");
    if (message) return message;
    return t("Pick a preset or set your own colors.");
  }, [message, t]);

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
    setMessage(t("Saving…"));
    const timer = setTimeout(async () => {
      try {
        const data = await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: { theme } });
        noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
        setMessage(t("Saved"));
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
    setMessage(t("Match colors from logo…"));
    try {
      const data = await api(`/api/surveys/${survey.id}/ai/theme`, { method: "POST" });
      if (![data.primary, data.background, data.text, data.card].every((color) => /^#[0-9a-f]{6}$/.test(String(color || "")))) {
        throw new Error(t("Server returned an invalid color"));
      }
      setTheme((current) => ({
        ...current,
        preset: "logo",
        primary: data.primary,
        background: data.background,
        text: data.text,
        card: data.card,
      }));
      setMessage(t("Saved"));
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
    if (file.size > 10_000_000) {
      setMessage(t("Logo must be at most 10 MB"));
      return;
    }
    if (file.type && !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      setMessage(t("Allowed formats: PNG, JPEG, WebP, and GIF"));
      return;
    }
    setMessage(t("Uploading logo…"));
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/surveys/${survey.id}/logo`, { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || t("Could not add logo"));
      setHasLogo(Boolean(data.hasLogo));
      setLogoFileUrl(data.logoFileUrl || "");
      setLogoVersion(data.logoVersion || Date.now());
      noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
      setMessage(t("Saved"));
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function removeLogo() {
    setMessage(t("Remove logo…"));
    try {
      const data = await api(`/api/surveys/${survey.id}/logo`, { method: "DELETE" });
      setHasLogo(Boolean(data.hasLogo));
      setLogoFileUrl(data.logoFileUrl || "");
      setLogoVersion(data.logoVersion || Date.now());
      noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
      setTheme((current) => (current.logoUrl ? { ...current, logoUrl: "" } : current));
      setMessage(t("Saved"));
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="space-y-5 rounded-2xl border border-line bg-card p-5">
        <div>
          <h2 className="text-lg font-semibold">{t("Theme")}</h2>
          <p className="mt-1 text-sm text-muted" aria-live="polite">
            {statusLine}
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
              {t(PRESET_LABELS[preset.label] || preset.label)}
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
              {picking ? t("Matching colors…") : t("From logo")}
            </button>
          ) : null}
        </div>
        {hasLogo && !aiEnabled ? <p className="text-sm text-muted">{t("No OPENAI_API_KEY. Logo color matching is disabled.")}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["primary", t("Accent color")],
            ["background", t("Background")],
            ["text", t("Text")],
            ["card", t("Card")],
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
          <span className="mb-1.5 block font-medium">{t("Logo")}</span>
          {logoSrc ? <SurveyLogo src={logoSrc} /> : <p className="mb-3 text-xs text-muted">{t("No logo. Upload a file or enter a URL.")}</p>}
          <div className="flex flex-wrap gap-2">
            <label className={buttonClass("secondary", `relative ${canWrite ? "cursor-pointer" : "pointer-events-none opacity-50"}`)}>
              <Icon name="upload" />
              {t("Add logo")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
                className="absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                disabled={!canWrite}
                onChange={onLogoFile}
              />
            </label>
            {logoSrc ? (
              <Button variant="ghost" icon="trash" disabled={!canWrite} onClick={removeLogo}>
                {t("Delete")}
              </Button>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-muted">{t("Upload allowed: PNG, JPEG, WebP, GIF up to 10 MB. Uploaded file overrides URL.")}</p>
        </div>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Logo URL")}</span>
          <input className={fieldClass} disabled={!canWrite} value={theme.logoUrl || ""} placeholder="https://" onChange={(event) => setTheme((current) => ({ ...current, logoUrl: event.target.value }))} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Font")}</span>
          <select className={fieldClass} disabled={!canWrite} value={theme.font} onChange={(event) => setTheme((current) => ({ ...current, font: event.target.value }))}>
            <option value="sans">{t("Sans-serif")}</option>
            <option value="serif">{t("Serif")}</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Button label")}</span>
          <input className={fieldClass} disabled={!canWrite} maxLength={40} value={theme.buttonText} onChange={(event) => setTheme((current) => ({ ...current, buttonText: event.target.value }))} />
        </label>
        <TokenField label={t("Thank-you title")} value={theme.thankYouTitle} disabled={!canWrite} maxLength={120} menu={{ survey, scope: "survey", attributeKeys }} onChange={(thankYouTitle) => setTheme((current) => ({ ...current, thankYouTitle }))} />
        <TokenField label={t("Thank-you text")} multiline rows={3} value={theme.thankYouText} disabled={!canWrite} maxLength={500} menu={{ survey, scope: "survey", attributeKeys }} onChange={(thankYouText) => setTheme((current) => ({ ...current, thankYouText }))} />
        <TokenField label={t("Screen-out title")} value={theme.screenOutTitle} disabled={!canWrite} maxLength={120} menu={{ survey, scope: "survey", attributeKeys }} onChange={(screenOutTitle) => setTheme((current) => ({ ...current, screenOutTitle }))} />
        <TokenField label={t("Screen-out text")} multiline rows={3} value={theme.screenOutText} disabled={!canWrite} maxLength={500} menu={{ survey, scope: "survey", attributeKeys }} onChange={(screenOutText) => setTheme((current) => ({ ...current, screenOutText }))} />
        {!canWrite ? <p className="text-sm text-muted">{t("Viewer can preview the design but cannot save changes.")}</p> : null}
      </section>
      <SurveyRunner
        survey={{ id: survey.id, title: survey.title, description: survey.description, theme, pages: samplePages, hasLogo, logoFileUrl, logoVersion, variables: survey.variables }}
        pipeCatalog={survey}
        mode="preview"
        embedded
        branches={branches}
      />
    </div>
  );
}