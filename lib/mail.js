import nodemailer from "nodemailer";
import { resendConfigured, teamSmtpReady } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import { clampText, escapeHtml, isEmail } from "@/lib/text";
import { Team } from "@/models";

export const MAIL_MISSING = "Poczta nie jest skonfigurowana";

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
  await transporter.sendMail({
    from: smtp.from,
    to,
    subject,
    text,
    html,
  });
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
  if (response.ok) return;
  const data = await response.json().catch(() => ({}));
  const message = String(data?.message || data?.error || "").trim();
  throw new Error(message || "Nie udało się wysłać wiadomości przez Resend");
}

export async function sendMail({ teamId, to, subject, text, html }) {
  const team = await teamFor(teamId);
  const message = { to, subject, text, html };
  if (teamSmtpReady(team)) {
    await sendSmtp(team.smtp, message);
    return { via: "smtp" };
  }
  if (resendConfigured()) {
    await sendResend(message);
    return { via: "resend" };
  }
  throw new Error(MAIL_MISSING);
}

export function defaultEmailSubject() {
  return "Zaproszenie do ankiety: {{ankieta}}";
}

export function defaultEmailBody() {
  return "Dzień dobry,\n\nprosimy o wypełnienie ankiety „{{ankieta}}”.\n\n{{link}}\n\nDziękujemy.";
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

export function mailHtml({ title, paragraphs, link, linkLabel }) {
  const body = paragraphs
    .map((paragraph) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(paragraph)}</p>`)
    .join("");
  const button = link
    ? `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#5d16cd;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block">${escapeHtml(linkLabel || "Otwórz")}</a></p>`
    : "";
  return `<div style="font-family:sans-serif;color:#14212b;max-width:560px"><p style="font-weight:600;margin:0 0 16px">${escapeHtml(title)}</p>${body}${button}</div>`;
}
