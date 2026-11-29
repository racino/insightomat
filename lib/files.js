export const FILE_MAX_MB = 25;
export const FILE_DEFAULT_MB = 5;
export const FILE_MAX_COUNT = 10;
export const FILE_DEFAULT_COUNT = 1;
const EXTENSION_LIMIT = 40;
const FILE_KEY_RE =
  /^insightomat\/files\/([a-f0-9]{24})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.([a-z0-9]{1,12}))?$/i;
const CONTENT_TYPE_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,80}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,80}$/;
const ACTIVE_DOWNLOAD_TYPES = new Set(["text/html", "application/xhtml+xml", "image/svg+xml"]);

export function isFile(type) {
  return type === "file";
}

export function blankFileSettings() {
  return { extensions: [], maxMb: FILE_DEFAULT_MB, maxFiles: FILE_DEFAULT_COUNT };
}

function extensionList(raw) {
  const source = Array.isArray(raw) ? raw : String(raw || "").split(/[\s,;]+/);
  const extensions = [];
  const seen = new Set();
  for (const item of source) {
    const ext = String(item || "")
      .trim()
      .toLowerCase()
      .replace(/^\.+/, "");
    if (!/^[a-z0-9]{1,12}$/.test(ext) || seen.has(ext)) continue;
    seen.add(ext);
    extensions.push(ext);
    if (extensions.length >= EXTENSION_LIMIT) break;
  }
  return extensions;
}

export function normalizeFileSettings(raw) {
  const maxMb = Number(raw?.maxMb);
  const maxFiles = Number(raw?.maxFiles);
  return {
    extensions: extensionList(raw?.extensions),
    maxMb: Math.min(FILE_MAX_MB, Math.max(1, Number.isFinite(maxMb) && maxMb > 0 ? Math.round(maxMb) : FILE_DEFAULT_MB)),
    maxFiles: Math.min(FILE_MAX_COUNT, Math.max(1, Number.isFinite(maxFiles) && maxFiles > 0 ? Math.round(maxFiles) : FILE_DEFAULT_COUNT)),
  };
}

export function fileMaxBytes(question) {
  return normalizeFileSettings(question?.settings).maxMb * 1024 * 1024;
}

export function fileDisplayName(name) {
  const base = String(name || "").split(/[/\\]/).pop() || "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned || cleaned === "." || cleaned === "..") return "plik";
  return cleaned.slice(0, 180);
}

export function fileExtension(name) {
  const match = /\.([a-z0-9]{1,12})$/i.exec(fileDisplayName(name));
  return match ? match[1].toLowerCase() : "";
}

export function fileContentType(raw) {
  const base = String(raw || "").split(";")[0].trim().toLowerCase();
  return CONTENT_TYPE_RE.test(base) ? base : "application/octet-stream";
}

export function downloadContentType(raw) {
  const type = fileContentType(raw);
  return ACTIVE_DOWNLOAD_TYPES.has(type) ? "application/octet-stream" : type;
}

export function fileObjectKey(surveyId, extension) {
  const id = String(surveyId || "");
  if (!/^[a-f0-9]{24}$/i.test(id)) return "";
  const ext = /^[a-z0-9]{1,12}$/.test(extension) ? `.${extension}` : "";
  return `insightomat/files/${id}/${crypto.randomUUID()}${ext}`;
}

export function isFileKey(surveyId, key) {
  const match = FILE_KEY_RE.exec(String(key || ""));
  if (!match) return false;
  return match[1].toLowerCase() === String(surveyId || "").toLowerCase();
}

export function keyExtension(key) {
  const match = FILE_KEY_RE.exec(String(key || ""));
  return match?.[3] ? match[3].toLowerCase() : "";
}

export function formatFileSize(bytes) {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size < 0) return "";
  if (size < 1024) return `${Math.round(size)} B`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB`;
}

export function formatFiles(value) {
  if (!Array.isArray(value)) return "";
  return value
    .map((item) => fileDisplayName(item?.name))
    .filter(Boolean)
    .join(", ");
}

export function fileFilled(value) {
  if (!Array.isArray(value) || !value.length) return false;
  return value.some((item) => item && typeof item === "object" && (item.preview === true || FILE_KEY_RE.test(String(item.key || ""))));
}

export function fileAnswerError(question, value) {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
    return question?.required ? "required" : null;
  }
  if (!Array.isArray(value)) return "file";
  const settings = normalizeFileSettings(question?.settings);
  if (value.length > settings.maxFiles) return "file_count";
  const previews = value.filter((item) => item?.preview);
  if (previews.length && previews.length !== value.length) return "file";
  const maxBytes = settings.maxMb * 1024 * 1024;
  const seen = new Set();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return "file";
    const name = fileDisplayName(item.name);
    const ext = fileExtension(name);
    if (settings.extensions.length && !settings.extensions.includes(ext)) return "file_type";
    const size = Number(item.size);
    if (!Number.isFinite(size) || size < 1) return "file";
    if (size > maxBytes) return "file_size";
    if (item.preview) continue;
    const key = String(item.key || "");
    if (!FILE_KEY_RE.test(key) || keyExtension(key) !== ext || seen.has(key)) return "file";
    seen.add(key);
  }
  return null;
}

export function cleanFileAnswer(surveyId, question, value) {
  if (fileAnswerError(question, value)) return null;
  if (!Array.isArray(value) || !value.length || value.some((item) => item?.preview)) return null;
  const files = [];
  for (const item of value) {
    const key = String(item.key || "");
    if (!isFileKey(surveyId, key)) return null;
    files.push({
      key,
      name: fileDisplayName(item.name),
      contentType: fileContentType(item.contentType),
      size: Math.round(Number(item.size)),
    });
  }
  return files;
}

export function presentFiles(question, answer) {
  const type = question?.type || answer?.type;
  if (!isFile(type) || !Array.isArray(answer?.value)) return [];
  return answer.value
    .filter((item) => item && typeof item.key === "string" && item.key)
    .map((item) => ({
      key: item.key,
      name: fileDisplayName(item.name),
      contentType: fileContentType(item.contentType),
      size: Number(item.size) || 0,
    }));
}

export function uploadedFileByKey(answers, key) {
  for (const answer of answers || []) {
    if (!Array.isArray(answer?.value)) continue;
    const file = answer.value.find((item) => item && item.key === key);
    if (file) return file;
  }
  return null;
}
