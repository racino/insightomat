import {
  FILE_MAX_MB,
  fileContentType,
  fileDisplayName,
  fileExtension,
  fileObjectKey,
  isFile,
  normalizeFileSettings,
} from "@/lib/files";
import { putR2Object, r2Configured } from "@/lib/r2";
import { recordUsage } from "@/lib/usage";

const ABSOLUTE_MAX_BYTES = FILE_MAX_MB * 1024 * 1024;

function findQuestion(survey, questionId) {
  for (const page of survey?.pages || []) {
    for (const question of page.questions || []) {
      if (question.id === questionId) return question;
    }
  }
  return null;
}

export async function storeFileUpload({ survey, teamId, questionId, name, contentType, size, readBody }) {
  if (!r2Configured()) return { error: "chrome.file_failed", status: 500 };
  const question = findQuestion(survey, String(questionId || ""));
  if (!question || !isFile(question.type)) return { error: "chrome.file_missing", status: 400 };
  const settings = normalizeFileSettings(question.settings);
  const displayName = fileDisplayName(name);
  const ext = fileExtension(displayName);
  if (settings.extensions.length && !settings.extensions.includes(ext)) return { error: "chrome.file_type", status: 400 };
  const maxBytes = Math.min(settings.maxMb * 1024 * 1024, ABSOLUTE_MAX_BYTES);
  const declared = Number(size);
  if (!Number.isFinite(declared) || declared < 1 || declared > maxBytes) return { error: "chrome.file_too_big", status: 400 };
  const key = fileObjectKey(survey.id, ext);
  if (!key) return { error: "chrome.file_failed", status: 500 };
  let body;
  try {
    body = Buffer.from(await readBody());
  } catch {
    return { error: "chrome.file_failed", status: 400 };
  }
  if (!body.length || body.length > maxBytes) return { error: "chrome.file_too_big", status: 400 };
  const type = fileContentType(contentType);
  try {
    await putR2Object({ key, body, contentType: type });
    await recordUsage({
      teamId: teamId || survey.teamId,
      surveyId: survey.id || survey._id,
      storageBytes: body.length,
    });
    return { key, name: displayName, contentType: type, size: body.length };
  } catch (error) {
    console.error("Plik:", String(error?.message || error).slice(0, 300));
    return { error: "chrome.file_failed", status: 500 };
  }
}
