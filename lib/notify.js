import { appUrl, formatAccountCount } from "@/lib/config";

const WEBHOOK_HOST = "chat.googleapis.com";

function webhookUrl() {
  const raw = String(process.env.GOOGLE_CHAT_WEBHOOK_URL || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.hostname !== WEBHOOK_HOST) return "";
    return url.toString();
  } catch {
    return "";
  }
}

function line(label, value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text ? `${label}: ${text}` : "";
}

export function chatConfigured() {
  return Boolean(webhookUrl());
}

export function contactNotice({ name, email, company, topic, message, page }) {
  const body = String(message ?? "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return [
    "Contact form",
    line("Name", name),
    line("Email", email),
    line("Company", company),
    line("Topic", topic),
    line("Page", page),
    body ? `Message:\n${body}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function accountNotice({ name, email, teamName, invited }) {
  return [
    "New account",
    line("Name", name),
    line("Email", email),
    line("Team", teamName),
    line("Source", invited ? "team invitation" : "registration"),
  ]
    .filter(Boolean)
    .join("\n");
}

export function surveyNotice({ title, surveyId, userName, userEmail, teamName, source }) {
  const id = String(surveyId || "").trim();
  const author = [userName, userEmail].map((part) => String(part || "").trim()).filter(Boolean).join(" · ");
  return [
    "New survey",
    line("Title", title),
    line("Author", author),
    line("Team", teamName),
    line("Source", source),
    line("Link", id ? `${appUrl()}/surveys/${id}` : ""),
  ]
    .filter(Boolean)
    .join("\n");
}

export function limitUnlockNotice({ kind, name, email, teamName, emailsUsed, emailLimit, tokensUsed, tokenLimit }) {
  const label = kind === "email" ? "emails" : kind === "tokens" ? "tokens" : "emails and tokens";
  return [
    "Limit unlock request",
    line("Limit", label),
    line("Name", name),
    line("Email", email),
    line("Team", teamName),
    line("Emails", `${formatAccountCount(emailsUsed)} / ${formatAccountCount(emailLimit)}`),
    line("Tokens", `${formatAccountCount(tokensUsed)} / ${formatAccountCount(tokenLimit)}`),
  ]
    .filter(Boolean)
    .join("\n");
}

export async function postChat(text) {
  const url = webhookUrl();
  const body = String(text || "").trim();
  if (!url || !body) return false;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({ text: body.slice(0, 4000) }),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`Google Chat ${response.status}`);
  return true;
}

export async function notifyChat(text) {
  try {
    return await postChat(text);
  } catch (error) {
    console.error("Google Chat:", String(error?.message || error).slice(0, 200));
    return false;
  }
}