import { createHash, randomBytes } from "crypto";

export function hashApiKey(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function generateApiKey() {
  const token = `ak_${randomBytes(32).toString("base64url")}`;
  return { token, hash: hashApiKey(token), prefix: token.slice(0, 12) };
}
