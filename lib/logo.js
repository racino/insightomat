import { putR2Object, r2Configured, r2PublicUrl } from "@/lib/r2";
import { recordUsage } from "@/lib/usage";

export const MAX_LOGO_BYTES = 10_000_000;

const EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function imageType(bytes, maxBytes = MAX_LOGO_BYTES) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12 || bytes.length > maxBytes) return "";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const gif = bytes.subarray(0, 6).toString("ascii");
  if (gif === "GIF87a" || gif === "GIF89a") return "image/gif";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return "";
}

export function logoObjectKey(surveyId, contentType, version) {
  const ext = EXTENSIONS[contentType];
  if (!ext) return "";
  return `insightomat/${surveyId}/${version}.${ext}`;
}

export function logoMeta(survey, logo = survey?.logo) {
  const key = String(logo?.key || "");
  const time = logo?.updatedAt ? new Date(logo.updatedAt).getTime() : 0;
  return {
    hasLogo: Boolean(key),
    logoVersion: Number.isFinite(time) ? time : 0,
    logoFileUrl: r2PublicUrl(key),
  };
}

export async function storeSurveyLogo(surveyId, bytes, contentType, teamId, userId) {
  if (!r2Configured()) throw new Error("Brak konfiguracji R2");
  const updatedAt = new Date();
  const key = logoObjectKey(surveyId, contentType, updatedAt.getTime());
  if (!key) throw new Error("Nie udało się zapisać logo");
  await putR2Object({ key, body: bytes, contentType });
  await recordUsage({ teamId, userId, surveyId, storageBytes: bytes.length });
  return { key, contentType, updatedAt };
}

