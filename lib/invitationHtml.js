import { translate } from "@/lib/locale";
import { buttonInk, resolveTheme } from "@/lib/theme";
import { escapeHtml } from "@/lib/text";

const GREETING_KEY = "Hello, please complete a short survey.";
const REMINDER_KEY = "This is a reminder to complete a short survey.";
const PLAIN_FOLLOWUP_KEY =
  '<p>Reminder about the survey {{ankieta}}.</p><p><a href="{{link}}">Fill in the survey</a></p>';
const FILL_SURVEY_KEY = "Fill in the survey";

const LEGACY_GREETING_PL = "Dzień dobry, prosimy o wypełnienie krótkiej ankiety.";
const LEGACY_REMINDER_PL = "Przypominamy o wypełnieniu krótkiej ankiety.";
const LEGACY_PLAIN_FOLLOWUP_PL =
  '<p>Przypominamy o ankiecie {{ankieta}}.</p><p><a href="{{link}}">Wypełnij ankietę</a></p>';

function greeting(locale) {
  return translate(locale, GREETING_KEY);
}

function reminder(locale) {
  return translate(locale, REMINDER_KEY);
}

function plainFollowupHtml(locale) {
  return translate(locale, PLAIN_FOLLOWUP_KEY);
}

function surveyButtonLabel(locale) {
  return translate(locale, FILL_SURVEY_KEY);
}

function themedMailHtml(theme, bodyHtml, locale = "en") {
  const resolved = resolveTheme(theme);
  const primary = resolved.primary;
  const ink = buttonInk(primary);
  const logo = resolved.logoUrl
    ? `<img src="${escapeHtml(resolved.logoUrl)}" alt="" width="140" style="display:block;margin:0 0 16px;max-width:160px;height:auto;border:0">`
    : "";
  const label = escapeHtml(surveyButtonLabel(locale));
  const button = `<p style="margin:20px 0 0"><a href="{{link}}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:${escapeHtml(primary)};color:${escapeHtml(ink)};font-size:14px;font-weight:600;line-height:1.2;text-decoration:none">${label}</a></p>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${escapeHtml(resolved.background)}" style="background:${escapeHtml(resolved.background)}"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px"><tr><td bgcolor="${escapeHtml(resolved.card)}" style="background:${escapeHtml(resolved.card)};border-radius:16px;padding:24px;font-family:sans-serif;color:${escapeHtml(resolved.text)}">${logo}<p style="margin:0 0 12px;font-size:18px;font-weight:600;line-height:1.4">{{ankieta}}</p>${bodyHtml}${button}</td></tr></table></td></tr></table>`;
}

export function themedInvitationHtml(theme, locale = "en") {
  return themedMailHtml(theme, `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${greeting(locale)}</p>{{pierwsze_pytanie}}`, locale);
}

export function themedFollowupHtml(theme, locale = "en") {
  return themedMailHtml(theme, `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${reminder(locale)}</p>`, locale);
}

export function isPlainFollowup(html) {
  const source = String(html || "").trim();
  return (
    source === plainFollowupHtml("en") ||
    source === plainFollowupHtml("pl") ||
    source === LEGACY_PLAIN_FOLLOWUP_PL
  );
}

export function followupHtml(invitationHtml, theme, locale = "en") {
  const source = String(invitationHtml || "").trim();
  if (!source || isPlainFollowup(source)) return themedFollowupHtml(theme, locale);
  let html = source.replace(/\{\{\s*pierwsze_pytanie\s*\}\}/g, "");
  const pairs = [
    [greeting("en"), reminder("en")],
    [greeting("pl"), reminder("pl")],
    [LEGACY_GREETING_PL, LEGACY_REMINDER_PL],
  ];
  for (const [from, to] of pairs) {
    html = html.replaceAll(from, to);
  }
  return html.trim() ? html : themedFollowupHtml(theme, locale);
}