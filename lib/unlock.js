import { jwtVerify, SignJWT } from "jose";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("Brak AUTH_SECRET");
  return new TextEncoder().encode(value);
}

export function unlockCookieName(slug) {
  return `ankiety_unlock_${slug}`;
}

export async function signUnlock(slug) {
  return new SignJWT({ slug })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("12h")
    .sign(secret());
}

export async function unlockValid(token, slug) {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.slug === slug;
  } catch {
    return false;
  }
}
