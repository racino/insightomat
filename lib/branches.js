import { createHash } from "crypto";
import { branchLabel, fold } from "@/lib/branchList";
import { parseCsvTable } from "@/lib/csv";

const MAX_CSV_CHARS = 1_500_000;
const MAX_ROWS = 5000;
const MAX_COLUMNS = 40;
const MAX_CELL = 500;

function uniqueHeaders(raw) {
  const seen = new Map();
  return raw.map((item, index) => {
    let base = String(item || "").trim() || `Kolumna ${index + 1}`;
    if (base === "__proto__" || base === "constructor" || base === "prototype") base = `${base} `;
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

export function parseBranchCsv(text) {
  const raw = String(text || "");
  if (raw.length > MAX_CSV_CHARS) return { error: "Plik CSV jest za duży" };
  const table = parseCsvTable(raw);
  if (table.length < 2) return { error: "Plik CSV jest pusty" };
  const dataCount = table.length - 1;
  if (dataCount > MAX_ROWS) return { error: "Plik CSV ma za dużo wierszy" };
  const headers = uniqueHeaders(table[0]);
  if (headers.length > MAX_COLUMNS) return { error: "Plik CSV ma za dużo kolumn" };
  const rows = table.slice(1);
  const samples = rows.slice(0, 8).map((row) =>
    Object.fromEntries(headers.map((header, index) => [header, String(row[index] ?? "").trim().slice(0, MAX_CELL)]))
  );
  return { headers, rows, samples, rowCount: dataCount };
}

function parseCoord(value, min, max) {
  const text = String(value || "").trim().replace(/\s/g, "").replace(",", ".");
  if (!text) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return Math.round(number * 1e6) / 1e6;
}

function branchKey(parts) {
  return createHash("sha256").update(parts.map((part) => fold(part)).join("|")).digest("hex").slice(0, 12);
}

export function buildBranchRows(headers, dataRows, mapping) {
  const seen = new Map();
  const rows = [];
  for (const raw of dataRows) {
    const cells = {};
    headers.forEach((header, index) => {
      cells[header] = String(raw[index] ?? "").trim().slice(0, MAX_CELL);
    });
    const name = mapping.name ? cells[mapping.name] : "";
    if (!name) continue;
    const street = mapping.street ? cells[mapping.street] : "";
    const postalCode = mapping.postalCode ? cells[mapping.postalCode] : "";
    const city = mapping.city ? cells[mapping.city] : "";
    const lat = parseCoord(mapping.latitude ? cells[mapping.latitude] : "", -90, 90);
    const lng = parseCoord(mapping.longitude ? cells[mapping.longitude] : "", -180, 180);
    const base = branchKey([name, city, street, postalCode]);
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    const row = {
      id: count === 1 ? base : `${base}-${count}`,
      cells,
      name,
      street,
      postalCode,
      city,
      lat,
      lng,
    };
    row.label = branchLabel(row);
    rows.push(row);
  }
  return rows;
}

export function cleanFilename(value) {
  const name = String(value || "").replace(/[/\\]/g, "").trim();
  return name.slice(0, 120) || "oddzialy.csv";
}
