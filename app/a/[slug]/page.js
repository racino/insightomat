import { cookies, headers } from "next/headers";
import { AuthFrame } from "@/components/brand";
import { ClosedSurvey, PasswordGate } from "@/components/PublicSurvey";
import { SurveyRunner } from "@/components/SurveyRunner";
import { getPublicState } from "@/lib/access";
import { seedPick } from "@/lib/campaign";
import { captchaCookieName, captchaValid, inviteCookieName } from "@/lib/inviteGate";
import { chooseLocale, chromeText, languageCookieName } from "@/lib/i18n";
import { captureQueryParams } from "@/lib/params";
import { unlockCookieName } from "@/lib/unlock";

export const dynamic = "force-dynamic";

export default async function PublicSurveyPage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const recipient = Array.isArray(query.r) ? query.r[0] : query.r || "";
  const pick = Array.isArray(query.pick) ? query.pick[0] : query.pick || "";
  const requestedLang = Array.isArray(query.lang) ? query.lang[0] : query.lang || "";
  const queryParams = captureQueryParams(query);
  const embedded = (Array.isArray(query.embed) ? query.embed[0] : query.embed) === "1";
  const jar = await cookies();
  const headerStore = await headers();
  let state;
  try {
    state = await getPublicState(slug, {
      recipientToken: recipient,
      unlockToken: jar.get(unlockCookieName(slug))?.value || "",
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
    });
  } catch (error) {
    const message = error?.message || "";
    const lang = requestedLang || jar.get(languageCookieName(slug))?.value || headerStore.get("accept-language")?.slice(0, 2) || "en";
    return (
      <AuthFrame title={chromeText("chrome.survey_unavailable", lang) || "Survey temporarily unavailable"}>
        <p className="text-sm text-muted">{message.includes("MONGODB_URI") ? message : chromeText("chrome.open_failed", lang) || "Could not open the survey."}</p>
      </AuthFrame>
    );
  }
  if (state.state === "missing") {
    const lang = requestedLang || jar.get(languageCookieName(slug))?.value || "en";
    return (
      <AuthFrame title={chromeText("chrome.survey_not_found", lang) || "Survey not found"}>
        <p className="text-sm text-muted">{chromeText("chrome.link_inactive", lang) || "This link does not lead to active collection."}</p>
      </AuthFrame>
    );
  }
  const initialLocale = chooseLocale({
    locales: state.i18n?.locales,
    source: state.i18n?.source,
    requested: requestedLang,
    cookie: jar.get(languageCookieName(slug))?.value || "",
    acceptLanguage: headerStore.get("accept-language") || "",
  });
  const chrome = {
    theme: state.theme,
    title: state.title,
    i18n: state.i18n,
    initialLocale,
    slug,
    hasLogo: state.hasLogo,
    logoFileUrl: state.logoFileUrl,
    logoVersion: state.logoVersion,
    embedded,
  };
  if (state.state === "closed") return <ClosedSurvey {...chrome} reasonCode={state.reasonCode} />;
  if (state.state === "password") return <PasswordGate {...chrome} />;
  const captchaPassed = await captchaValid(jar.get(captchaCookieName(slug))?.value || "", slug, recipient);
  const initialAnswers = state.draft?.answers || seedPick(state.survey, pick);
  return (
    <SurveyRunner
      survey={state.survey}
      mode="live"
      slug={slug}
      recipientToken={state.recipientToken}
      queryParams={queryParams}
      initialLocale={initialLocale}
      branches={state.branches || []}
      embedded={embedded}
      attributes={state.attributes || {}}
      captchaSiteKey={captchaPassed ? "" : state.captchaSiteKey || ""}
      initialAnswers={initialAnswers}
      initialPageId={state.draft?.pageId || ""}
    />
  );
}
