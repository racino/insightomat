import { buttonInk, resolveTheme } from "@/lib/theme";
import { escapeHtml } from "@/lib/text";

const GREETING = "Dzień dobry, prosimy o wypełnienie krótkiej ankiety.";
const REMINDER = "Przypominamy o wypełnieniu krótkiej ankiety.";
const PLAIN_FOLLOWUP = `<p>Przypominamy o ankiecie {{ankieta}}.</p><p><a href="{{link}}">Wypełnij ankietę</a></p>`;

function themedMailHtml(theme, bodyHtml) {
  const resolved = resolveTheme(theme);
  const primary = resolved.primary;
  const ink = buttonInk(primary);
  const logo = resolved.logoUrl
    ? `<img src="${escapeHtml(resolved.logoUrl)}" alt="" width="140" style="display:block;margin:0 0 16px;max-width:160px;height:auto;border:0">`
    : "";
  const button = `<p style="margin:20px 0 0"><a href="{{link}}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:${escapeHtml(primary)};color:${escapeHtml(ink)};font-size:14px;font-weight:600;line-height:1.2;text-decoration:none">Wypełnij ankietę</a></p>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${escapeHtml(resolved.background)}" style="background:${escapeHtml(resolved.background)}"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px"><tr><td bgcolor="${escapeHtml(resolved.card)}" style="background:${escapeHtml(resolved.card)};border-radius:16px;padding:24px;font-family:sans-serif;color:${escapeHtml(resolved.text)}">${logo}<p style="margin:0 0 12px;font-size:18px;font-weight:600;line-height:1.4">{{ankieta}}</p>${bodyHtml}${button}</td></tr></table></td></tr></table>`;
}

export function themedInvitationHtml(theme) {
  return themedMailHtml(theme, `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${GREETING}</p>{{pierwsze_pytanie}}`);
}

export function themedFollowupHtml(theme) {
  return themedMailHtml(theme, `<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${REMINDER}</p>`);
}

export function isPlainFollowup(html) {
  return String(html || "").trim() === PLAIN_FOLLOWUP;
}

export function followupHtml(invitationHtml, theme) {
  const source = String(invitationHtml || "").trim();
  if (!source || isPlainFollowup(source)) return themedFollowupHtml(theme);
  const html = source
    .replace(/\{\{\s*pierwsze_pytanie\s*\}\}/g, "")
    .replaceAll(GREETING, REMINDER);
  return html.trim() ? html : themedFollowupHtml(theme);
}
