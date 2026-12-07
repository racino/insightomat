import nodemailer from "nodemailer";
import { BRAND_NAME, resendConfigured, teamSmtpReady } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { translate } from "@/lib/locale";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import { clampText, escapeHtml, isEmail } from "@/lib/text";
import { Team } from "@/models";

export const MAIL_MISSING = "Mail is not configured";

export function parseSender(value) {
  const raw = clampText(value, 200);
  const named = raw.match(/^(.*)<([^>]+)>$/);
  if (named) {
    const name = named[1].trim().replace(/^"|"$/g, "");
    const email = named[2].trim().toLowerCase();
    if (!isEmail(email)) return "";
    return name ? `${name} <${email}>` : email;
  }
  const email = raw.toLowerCase();
  return isEmail(email) ? email : "";
}

function cleanHost(value) {
  const host = clampText(value, 253);
  if (!/^[a-zA-Z0-9._-]+$/.test(host)) return "";
  return host;
}

export function normalizeSmtp(body, existing) {
  const host = cleanHost(body?.host);
  const from = parseSender(body?.from);
  const port = Number(body?.port);
  const user = clampText(body?.user, 200);
  const password = String(body?.password ?? "");
  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
    return { error: "Podaj host, port od 1 do 65535 i nadawcę w formacie e-mail albo Nazwa <email>" };
  }
  let passEnc = existing?.passEnc || "";
  if (password.trim()) passEnc = encryptSecret(password);
  if (!user) passEnc = "";
  if (user && !passEnc) return { error: "Podaj hasło SMTP" };
  return { smtp: { host, port, user, passEnc, from } };
}

export function mailPublic(team) {
  const smtp = team?.smtp || {};
  const ready = teamSmtpReady(team);
  return {
    mode: ready ? "smtp" : resendConfigured() ? "resend" : "none",
    host: smtp.host || "",
    port: smtp.port || 587,
    user: smtp.user || "",
    from: smtp.from || "",
    hasPassword: Boolean(smtp.passEnc),
  };
}

async function teamFor(teamId) {
  if (!teamId) return null;
  await connectDb();
  return Team.findById(teamId).select("+smtp.passEnc").lean();
}

async function sendSmtp(smtp, { to, subject, text, html }) {
  const port = Number(smtp.port);
  const pass = smtp.passEnc ? decryptSecret(smtp.passEnc) : "";
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port,
    secure: port === 465,
    auth: smtp.user ? { user: smtp.user, pass } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  const info = await transporter.sendMail({
    from: smtp.from,
    to,
    subject,
    text,
    html,
  });
  return String(info?.messageId || "");
}

async function sendResend({ to, subject, text, html }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to,
      subject,
      text,
      html,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok) return String(data?.id || "");
  const message = String(data?.message || data?.error || "").trim();
  throw new Error(message || "Nie udało się wysłać wiadomości przez Resend");
}

function emailDocument(html) {
  if (html == null || html === "") return html;
  const body = String(html);
  if (/<!doctype html|<html[\s>]/i.test(body)) return body;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f3f6f7">${body}</body></html>`;
}

export async function sendMail({ teamId, to, subject, text, html }) {
  const team = await teamFor(teamId);
  const message = { to, subject, text, html: emailDocument(html) };
  if (teamSmtpReady(team)) {
    const id = await sendSmtp(team.smtp, message);
    return { via: "smtp", id };
  }
  if (resendConfigured()) {
    const id = await sendResend(message);
    return { via: "resend", id };
  }
  throw new Error(MAIL_MISSING);
}

export function defaultEmailSubject(locale = "en") {
  return translate(locale, "Survey invitation: {{ankieta}}");
}

export function defaultEmailBody(locale = "en") {
  return translate(
    locale,
    "Hello,\n\nplease complete the survey “{{ankieta}}”.\n\n{{link}}\n\nThank you."
  );
}

export function fillTemplate(template, values, { html = false } = {}) {
  const source = values && typeof values === "object" ? values : {};
  return String(template || "").replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, raw) => {
    const key = String(raw || "").trim();
    if (!Object.prototype.hasOwnProperty.call(source, key)) return "";
    const value = source[key] ?? "";
    return html ? escapeHtml(value) : String(value);
  });
}

function keptParagraphs(paragraphs, link) {
  const href = String(link || "").trim();
  return (Array.isArray(paragraphs) ? paragraphs : [])
    .map((paragraph) => String(paragraph ?? "").trim())
    .filter((paragraph) => paragraph && paragraph !== "{{link}}" && paragraph !== href);
}

function mailButton(link, linkLabel, locale = "en") {
  const href = String(link || "").trim();
  if (!href) return "";
  const label = escapeHtml(linkLabel || translate(locale, "Open"));
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0"><tr><td align="center" bgcolor="#5d16cd" style="border-radius:8px;background:#5d16cd"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 18px;font-family:sans-serif;font-size:14px;font-weight:600;line-height:1.2;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;
}

export function mailHtml({ title, paragraphs, link, linkLabel, locale = "en" }) {
  const heading = String(title || "").trim();
  const titleHtml = heading
    ? `<p style="margin:0 0 16px;font-family:sans-serif;font-size:18px;font-weight:600;line-height:1.4;color:#14212b">${escapeHtml(heading)}</p>`
    : "";
  const body = keptParagraphs(paragraphs, link)
    .map((paragraph) => `<p style="margin:0 0 16px;font-family:sans-serif;font-size:15px;line-height:1.5;color:#14212b">${escapeHtml(paragraph)}</p>`)
    .join("");
  const brand = escapeHtml(BRAND_NAME);
  const footer = escapeHtml(translate(locale, "Message from {brand}", { brand: BRAND_NAME }));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f6f7" style="background:#f3f6f7"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px"><tr><td style="padding:0 0 16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="32" height="32" align="center" valign="middle" bgcolor="#5d16cd" style="width:32px;height:32px;background:#5d16cd;border-radius:8px;font-family:sans-serif;font-size:14px;font-weight:600;line-height:32px;color:#ffffff;text-align:center">I</td><td style="padding:0 0 0 8px;font-family:sans-serif;font-size:16px;font-weight:600;line-height:32px;color:#14212b">${brand}</td></tr></table></td></tr><tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e3e9ed;border-radius:16px;padding:24px">${titleHtml}${body}${mailButton(link, linkLabel, locale)}</td></tr><tr><td style="padding:16px 0 0;font-family:sans-serif;font-size:12px;line-height:1.5;color:#5c6d7a">${footer}</td></tr></table></td></tr></table>`;
}
