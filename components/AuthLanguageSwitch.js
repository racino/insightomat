"use client";

import { useT } from "@/components/locale";
import { LANG_COOKIE, LOCALES, localeLabel, normalizeLocale } from "@/lib/locale";

export function AuthLanguageSwitch() {
  const { locale, t } = useT();

  function choose(next) {
    if (next === locale) return;
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${LANG_COOKIE}=${normalizeLocale(next)}; path=/; max-age=31536000; samesite=lax${secure}`;
    window.location.reload();
  }

  return (
    <div className="mb-4 flex justify-end gap-1" role="group" aria-label={t("Language")}>
      {LOCALES.map((code) => {
        const active = code === locale;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${active ? "border-accent bg-accent text-white" : "border-line bg-card text-muted hover:text-ink"}`}
            onClick={() => choose(code)}
          >
            {localeLabel(code)}
          </button>
        );
      })}
    </div>
  );
}
