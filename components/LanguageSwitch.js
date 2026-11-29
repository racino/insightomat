"use client";

import { useEffect } from "react";
import { rememberLocale } from "@/lib/i18n";

export function LocaleCookie({ slug, locale }) {
  useEffect(() => {
    rememberLocale(slug, locale);
  }, [slug, locale]);
  return null;
}

export function LanguageSwitch({ locales, locale, label, primary, ink, onChange }) {
  if (!locales || locales.length < 2) return null;
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={label}>
      {locales.map((item) => {
        const active = item.code === locale;
        return (
          <button
            key={item.code}
            type="button"
            className="rounded-full border px-2.5 py-1 text-xs font-medium"
            style={{
              borderColor: active ? primary : "color-mix(in srgb, currentColor 18%, transparent)",
              background: active ? primary : "transparent",
              color: active ? ink : "inherit",
            }}
            aria-pressed={active}
            onClick={() => onChange(item.code)}
          >
            {item.name}
          </button>
        );
      })}
    </div>
  );
}
