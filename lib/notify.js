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

export function accountNotice({ name, email, teamName, invited }) {
  return [
    "Nowe konto",
    line("Imię", name),
    line("E-mail", email),
    line("Zespół", teamName),
    line("Źródło", invited ? "zaproszenie do zespołu" : "rejestracja"),
  ]
    .filter(Boolean)
    .join("\n");
}

export function surveyNotice({ title, surveyId, userName, userEmail, teamName, source }) {
  const id = String(surveyId || "").trim();
  const author = [userName, userEmail].map((part) => String(part || "").trim()).filter(Boolean).join(" · ");
  return [
    "Nowa ankieta",
    line("Tytuł", title),
    line("Autor", author),
    line("Zespół", teamName),
    line("Źródło", source),
    line("Link", id ? `${appUrl()}/ankiety/${id}` : ""),
  ]
    .filter(Boolean)
    .join("\n");
}

export function limitUnlockNotice({ kind, name, email, teamName, emailsUsed, emailLimit, tokensUsed, tokenLimit }) {
  const label = kind === "email" ? "e-maile" : kind === "tokens" ? "tokeny" : "e-maile i tokeny";
  return [
    "Prośba o odblokowanie limitu",
    line("Limit", label),
    line("Imię", name),
    line("E-mail", email),
    line("Zespół", teamName),
    line("E-maile", `${formatAccountCount(emailsUsed)} / ${formatAccountCount(emailLimit)}`),
    line("Tokeny", `${formatAccountCount(tokensUsed)} / ${formatAccountCount(tokenLimit)}`),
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
