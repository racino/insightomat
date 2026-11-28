import nodemailer from "nodemailer";
import { mailConfigured } from "@/lib/config";
import { escapeHtml } from "@/lib/text";

export function defaultEmailSubject() {
  return "Zaproszenie do ankiety: {{ankieta}}";
}

export function defaultEmailBody() {
  return "Dzień dobry,\n\nprosimy o wypełnienie ankiety „{{ankieta}}”.\n\n{{link}}\n\nDziękujemy.";
}

export function fillTemplate(template, values) {
  return String(template || "").replace(/\{\{(ankieta|link)\}\}/g, (_, key) => values[key] || "");
}

export async function sendMail({ to, subject, text, html }) {
  if (!mailConfigured()) throw new Error("SMTP nie jest skonfigurowany");
  const port = Number(process.env.SMTP_PORT);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject,
    text,
    html,
  });
}

export function mailHtml({ title, paragraphs, link, linkLabel }) {
  const body = paragraphs
    .map((paragraph) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(paragraph)}</p>`)
    .join("");
  const button = link
    ? `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#0f766e;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block">${escapeHtml(linkLabel || "Otwórz")}</a></p>`
    : "";
  return `<div style="font-family:sans-serif;color:#14212b;max-width:560px"><p style="font-weight:600;margin:0 0 16px">${escapeHtml(title)}</p>${body}${button}</div>`;
}
