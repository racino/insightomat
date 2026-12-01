export const BRAND_NAME = "Insightomat";

function accountLimit(name, fallback) {
  const raw = String(process.env[name] ?? "").trim();
  if (!/^\d+$/.test(raw)) return fallback;
  const number = Number(raw);
  if (number < 1 || number > 1_000_000_000) return fallback;
  return number;
}

export const ACCOUNT_EMAIL_LIMIT = accountLimit("ACCOUNT_EMAIL_LIMIT", 10);
export const ACCOUNT_TOKEN_LIMIT = accountLimit("ACCOUNT_TOKEN_LIMIT", 100_000);

export function formatAccountCount(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function aiEnabled() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export function resendConfigured() {
  return Boolean(process.env.RESEND_API_KEY && String(process.env.MAIL_FROM || "").trim());
}

export function teamSmtpReady(team) {
  const smtp = team?.smtp;
  if (!smtp) return false;
  const port = Number(smtp.port);
  const host = String(smtp.host || "").trim();
  const from = String(smtp.from || "").trim();
  return Boolean(host && Number.isInteger(port) && port >= 1 && port <= 65535 && from);
}

export function mailConfigured(team) {
  return teamSmtpReady(team) || resendConfigured();
}
