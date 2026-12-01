const RESERVED = new Set(["r", "lang", "embed", "pick", "__proto__", "constructor", "prototype"]);
const KEY = /^[\p{L}\p{N}_.-]+$/u;
const MAX_KEYS = 25;
const MAX_KEY = 64;
const MAX_VALUE = 500;

function pairs(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) return [];
  if (typeof URLSearchParams !== "undefined" && source instanceof URLSearchParams) return [...source.entries()];
  return Object.entries(source);
}

function firstValue(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "boolean") return "";
  return String(raw).replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, MAX_VALUE);
}

export function captureQueryParams(source) {
  const params = {};
  for (const [rawKey, rawValue] of pairs(source)) {
    if (Object.keys(params).length >= MAX_KEYS) break;
    const key = String(rawKey ?? "").trim();
    if (!key || key.length > MAX_KEY || RESERVED.has(key) || !KEY.test(key)) continue;
    if (Object.prototype.hasOwnProperty.call(params, key)) continue;
    const value = firstValue(rawValue);
    if (!value) continue;
    params[key] = value;
  }
  return params;
}
