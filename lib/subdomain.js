import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const SCRIPT = "/usr/local/bin/insightomat-subdomain";

export const RESERVED_SUBDOMAINS = new Set([
  "www",
  "mail",
  "smtp",
  "imap",
  "pop",
  "ftp",
  "api",
  "app",
  "admin",
  "panel",
  "static",
  "cdn",
  "ns1",
  "ns2",
  "status",
  "docs",
  "mcp",
  "autoconfig",
  "autodiscover",
  "cpanel",
  "webmail",
  "localhost",
  "insightomat",
  "w",
  "a",
  "login",
  "register",
  "settings",
  "surveys",
  "dashboards",
  "team",
  "preview",
  "invite",
  "features",
  "ai",
  "security",
  "open-source",
  "deployment",
  "use-cases",
  "pricing",
  "contact",
  "about",
]);

export function canonicalSubdomain(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function subdomainProblem(value) {
  const label = canonicalSubdomain(value);
  if (!label) return "";
  if (!/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(label)) {
    return "Adres może mieć od 3 do 32 znaków: małe litery, cyfry i myślnik.";
  }
  if (RESERVED_SUBDOMAINS.has(label)) return "Ten adres jest zarezerwowany.";
  return "";
}

export function subdomainHost(label) {
  return `${canonicalSubdomain(label)}.insightomat.com`;
}

function scriptFailure(error) {
  const detail = String(error?.stderr || error?.stdout || error?.message || "").replace(/\s+/g, " ").trim();
  return detail.slice(-240);
}

export async function provisionSubdomain(label, slug) {
  if (process.env.NODE_ENV !== "production") return;
  try {
    await execFileAsync(SCRIPT, ["add", canonicalSubdomain(label), String(slug)], { timeout: 120000 });
  } catch (error) {
    const detail = scriptFailure(error);
    throw new Error(detail || "Nie udało się wystawić certyfikatu.");
  }
}

export async function removeSubdomain(label) {
  if (process.env.NODE_ENV !== "production") return;
  try {
    await execFileAsync(SCRIPT, ["remove", canonicalSubdomain(label)], { timeout: 120000 });
  } catch (error) {
    const detail = scriptFailure(error);
    throw new Error(detail || "Nie udało się zdjąć adresu.");
  }
}
