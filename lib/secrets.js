import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

let cachedKey = null;

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Brak AUTH_SECRET");
  if (!cachedKey || cachedKey.secret !== secret) {
    cachedKey = { secret, value: scryptSync(secret, "ankiety-smtp", 32) };
  }
  return cachedKey.value;
}

export function encryptSecret(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptSecret(payload) {
  const [ivB64, tagB64, dataB64] = String(payload || "").split(".");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Nie można odczytać hasła SMTP");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const plain = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()]);
    return plain.toString("utf8");
  } catch {
    throw new Error("Nie można odczytać hasła SMTP");
  }
}
