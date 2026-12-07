import { cookies, headers } from "next/headers";
import { AuthFrame } from "@/components/brand";
import { LocaleCookie } from "@/components/LanguageSwitch";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { publicTheme } from "@/lib/access";
import { chooseLocale, languageCookieName, translator } from "@/lib/i18n";
import { buttonInk, resolveTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function ThanksPage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const requested = Array.isArray(query.lang) ? query.lang[0] : query.lang || "";
  const embedded = (Array.isArray(query.embed) ? query.embed[0] : query.embed) === "1";
  const screenOut = (Array.isArray(query.end) ? query.end[0] : query.end) === "screenout";
  let data = null;
  try {
    data = await publicTheme(slug);
  } catch {
    data = null;
  }
  if (!data) {
    return (
      <AuthFrame title="Thank you">
        <p className="text-sm text-muted">Your response has been saved.</p>
      </AuthFrame>
    );
  }
  const jar = await cookies();
  const headerStore = await headers();
  const locale = chooseLocale({
    locales: data.i18n?.locales,
    source: data.i18n?.source,
    requested,
    cookie: jar.get(languageCookieName(slug))?.value || "",
    acceptLanguage: headerStore.get("accept-language") || "",
  });
  const copy = translator(data.i18n, locale);
  const theme = resolveTheme({
    ...data.theme,
    thankYouTitle: copy.field("theme.thankYouTitle", data.theme?.thankYouTitle),
    thankYouText: copy.field("theme.thankYouText", data.theme?.thankYouText),
    screenOutTitle: copy.field("theme.screenOutTitle", data.theme?.screenOutTitle),
    screenOutText: copy.field("theme.screenOutText", data.theme?.screenOutText),
  });
  const ink = buttonInk(theme.primary);
  return (
    <ThemedFrame theme={data.theme} embedded={embedded} footerLead={copy.t("chrome.footer_tagline")}>
      <LocaleCookie slug={slug} locale={copy.locale} />
      {copy.locales.length > 1 ? (
        <nav className="mb-4 flex flex-wrap gap-2" aria-label={copy.t("chrome.language")}>
          {copy.locales.map((item) => {
            const active = item.code === copy.locale;
            return (
              <a
                key={item.code}
                href={`?lang=${item.code}${embedded ? "&embed=1" : ""}${screenOut ? "&end=screenout" : ""}`}
                className="rounded-full border px-2.5 py-1 text-xs font-medium"
                style={{
                  borderColor: active ? theme.primary : "color-mix(in srgb, currentColor 18%, transparent)",
                  background: active ? theme.primary : "transparent",
                  color: active ? ink : "inherit",
                }}
                aria-current={active ? "true" : undefined}
              >
                {item.name}
              </a>
            );
          })}
        </nav>
      ) : null}
      <SurveyLogo src={surveyLogoSrc({ hasLogo: data.hasLogo, logoFileUrl: data.logoFileUrl, logoUrl: theme.logoUrl, version: data.logoVersion })} />
      <h1 className="text-2xl font-semibold tracking-tight">{screenOut ? theme.screenOutTitle : theme.thankYouTitle}</h1>
      <p className="mt-3 text-sm leading-6 opacity-80">{screenOut ? theme.screenOutText : theme.thankYouText}</p>
    </ThemedFrame>
  );
}
