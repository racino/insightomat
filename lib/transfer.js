import { normalizeI18n } from "@/lib/i18n";
import { normalizeSurvey } from "@/lib/shape";

export const SURVEY_FILE_FORMAT = "webankieta";
export const SURVEY_FILE_VERSION = 1;

export function surveyFile(survey) {
  return {
    format: SURVEY_FILE_FORMAT,
    version: SURVEY_FILE_VERSION,
    title: survey.title,
    description: survey.description || "",
    status: survey.status === "open" ? "open" : "closed",
    theme: survey.theme,
    pages: survey.pages,
    i18n: normalizeI18n(survey.i18n),
  };
}

export function readSurveyFile(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Plik nie zawiera ankiety" };
  }
  if (input.format !== SURVEY_FILE_FORMAT) {
    return { ok: false, error: "Nierozpoznany format pliku" };
  }
  if (Number(input.version) !== SURVEY_FILE_VERSION) {
    return { ok: false, error: "Nieobsługiwana wersja pliku" };
  }
  const normalized = normalizeSurvey(input);
  if (!normalized.ok) return normalized;
  return { ok: true, survey: { ...normalized.survey, i18n: normalizeI18n(input.i18n) } };
}
