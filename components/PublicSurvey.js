"use client";

import { useState } from "react";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { buttonInk, resolveTheme } from "@/lib/theme";

export function PasswordGate({ slug, theme, title, hasLogo = false, logoFileUrl = "", logoVersion = 0 }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const colors = resolveTheme(theme);
  const logo = <SurveyLogo src={surveyLogoSrc({ hasLogo, logoFileUrl, logoUrl: colors.logoUrl, version: logoVersion })} />;

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/public/${slug}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Nieprawidłowe hasło");
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <ThemedFrame theme={theme}>
      {logo}
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm opacity-75">Ta ankieta jest chroniona hasłem.</p>
      <form className="mt-6 space-y-3" onSubmit={onSubmit}>
        <input
          type="password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          placeholder="Hasło dostępu"
        />
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
        <button type="submit" className="rounded-lg px-4 py-2 text-sm font-medium" style={{ background: colors.primary, color: buttonInk(colors.primary) }} disabled={pending}>
          {pending ? "Sprawdzanie…" : "Wejdź"}
        </button>
      </form>
    </ThemedFrame>
  );
}

export function ClosedSurvey({ theme, title, reason, hasLogo = false, logoFileUrl = "", logoVersion = 0 }) {
  const colors = resolveTheme(theme);
  return (
    <ThemedFrame theme={theme}>
      <SurveyLogo src={surveyLogoSrc({ hasLogo, logoFileUrl, logoUrl: colors.logoUrl, version: logoVersion })} />
      <h1 className="text-2xl font-semibold tracking-tight">{title || "Ankieta"}</h1>
      <p className="mt-3 text-sm leading-6 opacity-80">{reason}</p>
    </ThemedFrame>
  );
}
