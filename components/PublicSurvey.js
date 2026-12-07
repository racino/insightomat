"use client";

import { useState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { rememberLocale, translator } from "@/lib/i18n";
import { Icon } from "@/components/icons";
import { buttonInk, resolveTheme } from "@/lib/theme";

export function PasswordGate({ slug, theme, title, i18n, initialLocale = "", hasLogo = false, logoFileUrl = "", logoVersion = 0, embedded = false }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [locale, setLocale] = useState(initialLocale || i18n?.source || "pl");
  const copy = translator(i18n, locale);
  const colors = resolveTheme(theme);
  const ink = buttonInk(colors.primary);
  const logo = <SurveyLogo src={surveyLogoSrc({ hasLogo, logoFileUrl, logoUrl: colors.logoUrl, version: logoVersion })} />;

  function choose(next) {
    setLocale(next);
    rememberLocale(slug, next);
  }

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/public/${slug}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, locale: copy.locale }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || copy.t("chrome.password_bad"));
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <ThemedFrame theme={theme} embedded={embedded} footerLead={copy.t("chrome.footer_tagline")}>
      <LanguageSwitch locales={copy.locales} locale={copy.locale} label={copy.t("chrome.language")} primary={colors.primary} ink={ink} onChange={choose} />
      {logo}
      <h1 className="text-2xl font-semibold tracking-tight">{copy.field("survey.title", title)}</h1>
      <p className="mt-2 text-sm opacity-75">{copy.t("chrome.password_prompt")}</p>
      <form className="mt-6 space-y-3" onSubmit={onSubmit}>
        <input
          type="password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          placeholder={copy.t("chrome.password_placeholder")}
        />
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
        <button type="submit" className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium" style={{ background: colors.primary, color: ink }} disabled={pending}>
          <Icon name="login" />
          {pending ? copy.t("chrome.password_checking") : copy.t("chrome.password_enter")}
        </button>
      </form>
    </ThemedFrame>
  );
}

export function ClosedSurvey({ theme, title, reasonCode, i18n, initialLocale = "", slug = "", hasLogo = false, logoFileUrl = "", logoVersion = 0, embedded = false }) {
  const [locale, setLocale] = useState(initialLocale || i18n?.source || "pl");
  const copy = translator(i18n, locale);
  const colors = resolveTheme(theme);
  const ink = buttonInk(colors.primary);
  return (
    <ThemedFrame theme={theme} embedded={embedded} footerLead={copy.t("chrome.footer_tagline")}>
      <LanguageSwitch
        locales={copy.locales}
        locale={copy.locale}
        label={copy.t("chrome.language")}
        primary={colors.primary}
        ink={ink}
        onChange={(next) => {
          setLocale(next);
          rememberLocale(slug, next);
        }}
      />
      <SurveyLogo src={surveyLogoSrc({ hasLogo, logoFileUrl, logoUrl: colors.logoUrl, version: logoVersion })} />
      <h1 className="text-2xl font-semibold tracking-tight">{copy.field("survey.title", title) || copy.t("chrome.closed_survey")}</h1>
      <p className="mt-3 text-sm leading-6 opacity-80">{reasonCode ? copy.t(`chrome.${reasonCode}`) : ""}</p>
    </ThemedFrame>
  );
}
