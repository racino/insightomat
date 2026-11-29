import { plain } from "@/lib/text";
import { deleteR2Object, putR2Object, r2Configured, r2PublicUrl } from "@/lib/r2";
import { Survey } from "@/models";

export const MAX_LOGO_BYTES = 1_000_000;

const EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function imageType(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12 || bytes.length > MAX_LOGO_BYTES) return "";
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

function ownedLogoKey(surveyId, key) {
  const value = String(key || "");
  if (!new RegExp(`^insightomat/${surveyId}/\\d+\\.(png|jpg|webp|gif)$`).test(value)) return "";
  return value;
}

export function logoMeta(survey) {
  const key = String(survey?.logo?.key || "");
  const time = survey?.logo?.updatedAt ? new Date(survey.logo.updatedAt).getTime() : 0;
  return {
    hasLogo: Boolean(key),
    logoVersion: Number.isFinite(time) ? time : 0,
    logoFileUrl: r2PublicUrl(key),
  };
}

export async function saveSurveyLogo(survey, bytes, contentType) {
  if (!r2Configured()) throw new Error("Brak konfiguracji R2");
  const updatedAt = new Date();
  const key = logoObjectKey(survey._id, contentType, updatedAt.getTime());
  if (!key) throw new Error("Nie udało się zapisać logo");
  await putR2Object({ key, body: bytes, contentType });
  const result = await Survey.updateOne(
    { _id: survey._id, teamId: survey.teamId },
    { $set: { "logo.key": key, "logo.contentType": contentType, "logo.updatedAt": updatedAt }, $unset: { "logo.data": 1 } }
  );
  if (!result.matchedCount) {
    await deleteR2Object(key).catch(() => {});
    return null;
  }
  const previous = ownedLogoKey(survey._id, survey.logo?.key);
  if (previous && previous !== key) await deleteR2Object(previous).catch(() => {});
  return { hasLogo: true, logoVersion: updatedAt.getTime(), logoFileUrl: r2PublicUrl(key) };
}

export async function clearSurveyLogo(survey) {
  if (!r2Configured()) throw new Error("Brak konfiguracji R2");
  const updatedAt = new Date();
  const previous = ownedLogoKey(survey._id, survey.logo?.key);
  if (previous) await deleteR2Object(previous).catch(() => {});
  const set = {
    "logo.key": "",
    "logo.contentType": "",
    "logo.updatedAt": updatedAt,
  };
  if (survey.theme && typeof survey.theme === "object") {
    set.theme = { ...plain(survey.theme), logoUrl: "" };
  }
  if (survey.draft && typeof survey.draft === "object") {
    const draft = plain(survey.draft);
    if (draft.theme && typeof draft.theme === "object") draft.theme.logoUrl = "";
    set.draft = draft;
  }
  await Survey.updateOne({ _id: survey._id, teamId: survey.teamId }, { $set: set, $unset: { "logo.data": 1 } });
  return { hasLogo: false, logoVersion: updatedAt.getTime(), logoFileUrl: "" };
}
