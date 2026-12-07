import plBase from "@/lib/locale/pl";
import nav from "@/lib/locale/chunks/nav";
import builder from "@/lib/locale/chunks/builder";
import collect from "@/lib/locale/chunks/collect";
import panels from "@/lib/locale/chunks/panels";
import chrome from "@/lib/locale/chunks/chrome";
import extra from "@/lib/locale/chunks/extra";
import errors from "@/lib/locale/chunks/errors";
import catalog from "@/lib/locale/chunks/catalog";
import mail from "@/lib/locale/chunks/mail";

const pl = { ...plBase, ...nav, ...builder, ...collect, ...panels, ...chrome, ...extra, ...errors, ...catalog, ...mail };

export const LOCALES = ["en", "pl"];
export const DEFAULT_LOCALE = "en";
export const LANG_COOKIE = "lang";

const LOCALE_LABELS = {
  en: "English",
  pl: "Polski",
};

export function isLocale(value) {
  return LOCALES.includes(String(value || "").trim().toLowerCase());
}

export function normalizeLocale(value) {
  const code = String(value || "").trim().toLowerCase();
  return isLocale(code) ? code : DEFAULT_LOCALE;
}

export function localeLabel(code) {
  return LOCALE_LABELS[normalizeLocale(code)];
}

export function dictionaryFor(locale) {
  return normalizeLocale(locale) === "pl" ? pl : null;
}

export function interpolate(text, vars) {
  if (!vars) return text;
  return String(text).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (vars[name] != null ? String(vars[name]) : match));
}

export function translate(locale, text, vars) {
  const key = String(text ?? "");
  const dict = dictionaryFor(locale);
  return interpolate(dict && Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key, vars);
}

function polishPlural(count) {
  const value = Math.abs(Number(count)) || 0;
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (value === 1) return "one";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "few";
  return "many";
}

export function plural(locale, n, forms) {
  const lang = normalizeLocale(locale);
  const pack = forms?.[lang] || forms?.en || {};
  const count = Number(n) || 0;
  const key = lang === "pl" ? polishPlural(count) : count === 1 ? "one" : "other";
  const template = pack[key] || pack.other || pack.many || pack.one || "";
  return interpolate(template, { n: count, ...(forms?.vars || {}) });
}
