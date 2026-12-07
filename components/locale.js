"use client";

import { createContext, useContext, useMemo } from "react";
import { DEFAULT_LOCALE, interpolate, normalizeLocale, plural as pluralText } from "@/lib/locale";

const LocaleContext = createContext({ locale: DEFAULT_LOCALE, dictionary: null });

export function LocaleProvider({ locale = DEFAULT_LOCALE, dictionary = null, children }) {
  const value = useMemo(
    () => ({ locale: normalizeLocale(locale), dictionary: dictionary || null }),
    [locale, dictionary],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext).locale;
}

export function useT() {
  const { locale, dictionary } = useContext(LocaleContext);
  const t = (text, vars) => {
    const key = String(text ?? "");
    const translated = locale === "pl" && dictionary && Object.prototype.hasOwnProperty.call(dictionary, key) ? dictionary[key] : key;
    return interpolate(translated, vars);
  };
  return {
    locale,
    t,
    plural: (n, forms) => pluralText(locale, n, forms),
  };
}
