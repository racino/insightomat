import { clampText, nid } from "@/lib/text";

export const RECORDING_TYPES = new Set(["audio", "video"]);
export const MEDIA_MAX_BYTES = 24 * 1024 * 1024;
export const MEDIA_MIN_MS = 1000;
const DURATION_SLACK_MS = 2000;
const AUDIO_TYPES = new Set(["audio/webm", "audio/mp4"]);
const VIDEO_TYPES = new Set(["video/webm", "video/mp4"]);
const KEY_RE = /^insightomat\/media\/([a-f0-9]{24})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(webm|mp4|m4a)$/i;

export function isRecording(type) {
  return RECORDING_TYPES.has(type);
}

export function topicListIdOf(value) {
  const id = String(value || "");
  return /^[a-f0-9]{24}$/i.test(id) ? id.toLowerCase() : "";
}

export function blankRecordingSettings() {
  return {
    maxDurationSec: 120,
    transcript: true,
    summary: false,
    topicsEnabled: false,
    topicListId: "",
    topics: [],
  };
}

export function cleanTopics(raw) {
  const topics = [];
  const used = new Set();
  for (const item of (Array.isArray(raw) ? raw : []).slice(0, 8)) {
    const name = clampText(item?.name, 80);
    if (!name) continue;
    let id = String(item?.id || "");
    if (!/^[A-Za-z0-9-]{1,80}$/.test(id) || used.has(id)) id = nid();
    used.add(id);
    topics.push({ id, name, description: clampText(item?.description, 400) });
  }
  return topics;
}

export function normalizeRecordingSettings(raw) {
  const max = Number(raw?.maxDurationSec);
  const topicListId = topicListIdOf(raw?.topicListId);
  return {
    maxDurationSec: Math.min(180, Math.max(15, Number.isFinite(max) && max > 0 ? Math.round(max) : 120)),
    transcript: raw?.transcript !== false,
    summary: Boolean(raw?.summary),
    topicsEnabled: Boolean(raw?.topicsEnabled),
    topicListId,
    topics: topicListId ? [] : cleanTopics(raw?.topics),
  };
}

export function recordingMaxMs(question) {
  return normalizeRecordingSettings(question?.settings).maxDurationSec * 1000;
}

export function recordingNeedsAnalysis(question) {
  const settings = normalizeRecordingSettings(question?.settings);
  return Boolean(settings.transcript || settings.summary || (settings.topicsEnabled && (settings.topicListId || settings.topics.length)));
}

export function recordingContentType(questionType, raw) {
  const base = String(raw || "").split(";")[0].trim().toLowerCase();
  if (questionType === "audio" && AUDIO_TYPES.has(base)) return base;
  if (questionType === "video" && VIDEO_TYPES.has(base)) return base;
  return "";
}

export function recordingExtension(contentType) {
  if (contentType === "audio/webm" || contentType === "video/webm") return "webm";
  if (contentType === "audio/mp4") return "m4a";
  if (contentType === "video/mp4") return "mp4";
  return "";
}

export function recordingObjectKey(surveyId, contentType) {
  const ext = recordingExtension(contentType);
  const id = String(surveyId || "");
  if (!ext || !/^[a-f0-9]{24}$/i.test(id)) return "";
  return `insightomat/media/${id}/${crypto.randomUUID()}.${ext}`;
}

export function isRecordingKey(surveyId, key) {
  const match = KEY_RE.exec(String(key || ""));
  if (!match) return false;
  return match[1].toLowerCase() === String(surveyId || "").toLowerCase();
}

export function formatClock(ms) {
  const total = Math.max(0, Math.round(Number(ms) / 1000) || 0);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatSentiment(score) {
  const rounded = Math.round(Number(score) * 10) / 10;
  if (!Number.isFinite(rounded)) return "";
  return Math.max(-1, Math.min(1, rounded)).toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatRecording(question, value) {
  const kind = question?.type === "video" ? "Nagranie wideo" : "Nagranie audio";
  const ms = Number(value?.durationMs);
  if (!Number.isFinite(ms) || ms < MEDIA_MIN_MS) return kind;
  return `${kind} (${formatClock(ms)})`;
}

export function recordingFilled(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  if (value.preview) return Number(value.durationMs) >= MEDIA_MIN_MS;
  return typeof value.key === "string" && KEY_RE.test(value.key);
}

function recordingShape(question, value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.preview) return null;
  const contentType = recordingContentType(question?.type, value.contentType);
  if (!contentType) return null;
  const size = Number(value.size);
  if (!Number.isFinite(size) || size < 1 || size > MEDIA_MAX_BYTES) return null;
  const duration = Number(value.durationMs);
  const max = recordingMaxMs(question) + DURATION_SLACK_MS;
  if (!Number.isFinite(duration) || duration < MEDIA_MIN_MS || duration > max) return null;
  const key = String(value.key || "");
  if (!KEY_RE.test(key)) return null;
  const ext = recordingExtension(contentType);
  if (!key.toLowerCase().endsWith(`.${ext}`)) return null;
  return { key, contentType, durationMs: Math.round(duration), size: Math.round(size) };
}

export function recordingAnswerError(question, value) {
  if (!recordingFilled(value)) return question.required ? "required" : null;
  if (value.preview) return null;
  return recordingShape(question, value) ? null : "media";
}

export function cleanRecordingAnswer(surveyId, question, value) {
  const shape = recordingShape(question, value);
  if (!shape || !isRecordingKey(surveyId, shape.key)) return null;
  return shape;
}

export function recordingExportText(question, answer) {
  if (!answer?.value?.key) return "";
  const settings = normalizeRecordingSettings(question?.settings);
  const analysis = answer.analysis || {};
  const parts = [formatRecording(question, answer.value)];
  if (settings.transcript && analysis.transcript) parts.push(analysis.transcript);
  if (settings.summary && analysis.summary) parts.push(analysis.summary);
  if (settings.topicsEnabled) {
    for (const topic of analysis.topics || []) {
      if (!topic?.mentioned) continue;
      parts.push(`${topic.name}: ${formatSentiment(topic.score)}`);
    }
  }
  if (analysis.status === "pending") parts.push("Analiza w toku");
  if (analysis.status === "failed") parts.push("Nie udało się przetworzyć nagrania");
  return parts.join("\n");
}

export function presentRecording(question, answer) {
  const type = question?.type || answer?.type;
  if (!isRecording(type) || !answer?.value?.key) return null;
  const settings = question ? normalizeRecordingSettings(question.settings) : null;
  const analysis = answer.analysis || {};
  const topics = settings?.topicsEnabled
    ? (analysis.topics || []).filter((topic) => topic?.mentioned).map((topic) => ({ name: topic.name, score: Number(topic.score) || 0 }))
    : [];
  return {
    key: answer.value.key,
    contentType: answer.value.contentType || (type === "video" ? "video/webm" : "audio/webm"),
    durationMs: Number(answer.value.durationMs) || 0,
    status: analysis.status || "",
    transcript: settings ? (settings.transcript ? analysis.transcript || "" : "") : analysis.transcript || "",
    summary: settings ? (settings.summary ? analysis.summary || "" : "") : analysis.summary || "",
    topics,
  };
}
