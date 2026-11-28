export const BRAND_NAME = "Insightomat";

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
