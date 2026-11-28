import { randomBytes } from "crypto";

export function randomToken(bytes = 18) {
  return randomBytes(bytes).toString("base64url");
}
