import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { LANG_COOKIE, normalizeLocale, translate } from "@/lib/locale";

const YEAR = 60 * 60 * 24 * 365;

export async function readLangCookie() {
  try {
    const jar = await cookies();
    return normalizeLocale(jar.get(LANG_COOKIE)?.value);
  } catch {
    return normalizeLocale("");
  }
}

export async function setLangCookie(locale) {
  const jar = await cookies();
  jar.set(LANG_COOKIE, normalizeLocale(locale), {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR,
  });
}

export async function getLocale() {
  try {
    const ctx = await getSession();
    if (ctx?.user?.locale) return normalizeLocale(ctx.user.locale);
  } catch {
    // Brak konfiguracji albo bazy: zostaje język z ciasteczka.
  }
  return readLangCookie();
}

export async function translator() {
  const locale = await getLocale();
  return { locale, t: (text, vars) => translate(locale, text, vars) };
}
