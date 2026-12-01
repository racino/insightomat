import { jwtVerify, SignJWT } from "jose";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("Brak AUTH_SECRET");
  return new TextEncoder().encode(value);
}

export function turnstileConfigured() {
  return Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
}

export function turnstileSiteKey() {
  return turnstileConfigured() ? process.env.TURNSTILE_SITE_KEY : "";
}

export function inviteCookieName(slug) {
  return `ankiety_kod_${slug}`;
}

export function captchaCookieName(slug) {
  return `ankiety_captcha_${slug}`;
}

export async function signInviteSession({ slug, token, nonce }) {
  return new SignJWT({ slug, token, nonce })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("30d")
    .sign(secret());
}

export async function readInviteSession(token, slug, recipientToken) {
  if (!token) return "";
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.slug !== slug || payload.token !== recipientToken) return "";
    return String(payload.nonce || "");
  } catch {
    return "";
  }
}

export async function signCaptcha({ slug, token }) {
  return new SignJWT({ slug, token, kind: "captcha" })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("12h")
    .sign(secret());
}

export async function captchaValid(cookie, slug, recipientToken) {
  if (!turnstileConfigured()) return true;
  if (!cookie) return false;
  try {
    const { payload } = await jwtVerify(cookie, secret());
    return payload.kind === "captcha" && payload.slug === slug && payload.token === recipientToken;
  } catch {
    return false;
  }
}

export async function verifyTurnstile(token, ip) {
  if (!turnstileConfigured()) return true;
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      secret: process.env.TURNSTILE_SECRET_KEY,
      response: String(token || ""),
      remoteip: String(ip || ""),
    }),
  });
  const data = await response.json().catch(() => ({}));
  return Boolean(data.success);
}

const DRAFT_LIMIT = 100_000;

export function cleanDraft(answers, pageId) {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return { answers: {}, pageId: "" };
  let encoded = "";
  try {
    encoded = JSON.stringify(answers);
  } catch {
    return { answers: {}, pageId: "" };
  }
  if (encoded.length > DRAFT_LIMIT) return { error: "Szkic odpowiedzi jest za duży" };
  return {
    answers,
    pageId: String(pageId || "").slice(0, 80),
  };
}
