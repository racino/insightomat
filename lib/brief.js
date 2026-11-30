import { AccountError } from "@/lib/account/errors";

export const MAX_BRIEF_BYTES = 5 * 1024 * 1024;
export const MAX_BRIEF_CHARS = 120_000;

const TEXT_EXT = new Set(["txt", "md", "csv"]);
const SHEET_EXT = new Set(["xls", "xlsx"]);

function extension(filename) {
  const name = String(filename || "").trim().toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1);
}

function decodeBase64(contentBase64) {
  const clean = String(contentBase64 || "").replace(/\s/g, "");
  if (!clean) throw new AccountError("Brak pliku");
  if (clean.length > Math.ceil((MAX_BRIEF_BYTES * 4) / 3) + 8) {
    throw new AccountError("Plik jest za duży. Limit to 5 MB.");
  }
  const buffer = Buffer.from(clean, "base64");
  if (!buffer.length) throw new AccountError("Brak pliku");
  if (buffer.length > MAX_BRIEF_BYTES) throw new AccountError("Plik jest za duży. Limit to 5 MB.");
  return buffer;
}

function cleanText(value) {
  return String(value || "")
    .replace(/^\uFEFF/, "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function assertReadable(text) {
  const sample = text.slice(0, 2000);
  const bad = (sample.match(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g) || []).length;
  if (sample && bad / sample.length > 0.05) throw new AccountError("Nie udało się odczytać pliku");
  if (text.length < 10) throw new AccountError("Z pliku nie udało się odczytać tekstu");
  return text;
}

async function readOrFail(work) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AccountError) throw error;
    throw new AccountError("Nie udało się odczytać pliku");
  }
}

function textFromBuffer(buffer) {
  return cleanText(buffer.toString("utf8"));
}

async function excelText(buffer) {
  const loaded = await import("xlsx");
  const XLSX = loaded.read ? loaded : loaded.default;
  if (!XLSX?.read || !XLSX.utils?.sheet_to_csv) throw new AccountError("Nie udało się odczytać pliku");
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
  const names = workbook.SheetNames || [];
  const parts = [];
  for (const name of names) {
    const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[name] || {}, { blankrows: false });
    const text = cleanText(csv);
    if (!text) continue;
    parts.push(names.length > 1 ? `# ${name}\n${text}` : text);
  }
  return parts.join("\n\n");
}

async function pdfText(buffer) {
  const { extractText } = await import("unpdf");
  const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
  return cleanText(Array.isArray(text) ? text.join("\n") : text);
}

async function docxText(buffer) {
  const loaded = await import("mammoth");
  const mammoth = loaded.extractRawText ? loaded : loaded.default;
  const result = await mammoth.extractRawText({ buffer });
  return cleanText(result?.value || "");
}

export async function extractBriefText({ filename = "", contentBase64 = "" } = {}) {
  const buffer = decodeBase64(contentBase64);
  const ext = extension(filename);
  let text = "";
  if (TEXT_EXT.has(ext)) text = textFromBuffer(buffer);
  else if (SHEET_EXT.has(ext)) text = await readOrFail(() => excelText(buffer));
  else if (ext === "pdf") text = await readOrFail(() => pdfText(buffer));
  else if (ext === "docx") text = await readOrFail(() => docxText(buffer));
  else throw new AccountError("Dozwolone pliki: TXT, MD, CSV, PDF, DOCX, XLS i XLSX");
  return assertReadable(text);
}

export function surveyBriefMessage({ prompt = "", material = "" } = {}) {
  const instruction = String(prompt || "").trim();
  const source = String(material || "").trim().slice(0, MAX_BRIEF_CHARS);
  if (instruction.length > 4000) throw new Error("Opis jest za długi");
  if (instruction.length < 10 && source.length < 10) throw new Error("Opisz badanie nieco dokładniej");
  if (!source) return instruction;
  const lead = instruction ? `Polecenie:\n${instruction}` : "Ułóż ankietę na podstawie załączonego materiału.";
  return `${lead}\n\nMateriał:\n${source}`;
}
