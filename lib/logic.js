import { isContentBlock } from "@/lib/labels";
import { formatProbe } from "@/lib/probe";
import { fileAnswerError, formatFiles, isFile } from "@/lib/files";
import { formatRecording, isRecording, recordingAnswerError } from "@/lib/recording";
import { maxDiffComplete, maxDiffDesign, maxDiffTouched } from "@/lib/maxdiff";
import { isFilled, surveyView, traceSurvey } from "@/lib/rules";

export { isFilled, surveyView, traceSurvey };

export function listQuestions(survey) {
  const list = [];
  for (const page of survey?.pages || []) {
    for (const question of page.questions || []) {
      list.push({ ...question, pageId: page.id, pageTitle: page.title });
    }
  }
  return list;
}

export function visibleQuestions(page, startQuestionId) {
  const questions = page?.questions || [];
  if (!startQuestionId) return questions;
  const index = questions.findIndex((question) => question.id === startQuestionId);
  if (index < 0) return questions;
  return questions.slice(index);
}

export function answerError(question, value) {
  if (isContentBlock(question.type)) return null;
  if (isRecording(question.type)) return recordingAnswerError(question, value);
  if (isFile(question.type)) return fileAnswerError(question, value);
  if (question.type === "maxdiff") {
    if (!maxDiffTouched(value)) return question.required ? "required" : null;
    if (!maxDiffComplete(question, value)) return "maxdiff";
    return null;
  }
  const filled = isFilled(question, value);
  if (!filled) return question.required ? "required" : null;
  if (question.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())) {
    return "email";
  }
  if (question.type === "number" || question.type === "rating" || question.type === "nps") {
    const number = Number(value);
    if (Number.isNaN(number)) return "number";
    const min = question.type === "nps" ? 0 : question.type === "rating" ? 1 : question.settings?.min;
    const max = question.type === "nps" ? 10 : question.type === "rating" ? question.settings?.max || 5 : question.settings?.max;
    if (min != null && min !== "" && number < Number(min)) return `min:${min}`;
    if (max != null && max !== "" && number > Number(max)) return `max:${max}`;
    if ((question.type === "rating" || question.type === "nps") && !Number.isInteger(number)) return "scale";
  }
  if (question.type === "single" || question.type === "dropdown") {
    if (!(question.options || []).some((option) => option.id === value)) return "choose_one";
  }
  if (question.type === "branch") {
    const id = String(value || "").trim();
    if (!id) return question.required ? "required" : null;
    if (!(question.options || []).some((option) => option.id === id)) return "choose_one";
    return null;
  }
  if (question.type === "multi") {
    if (!Array.isArray(value) || value.some((id) => !(question.options || []).some((option) => option.id === id))) {
      return "choose_many";
    }
  }
  if (question.type === "date" && Number.isNaN(Date.parse(value))) return "date";
  if (question.type === "ranking") {
    const ids = (question.options || []).map((option) => option.id);
    if (!Array.isArray(value) || value.length !== ids.length || ids.some((id) => !value.includes(id))) {
      return "ranking";
    }
  }
  if (question.type === "matrix") {
    for (const row of question.rows || []) {
      const column = value?.[row.id];
      if (!column) return "matrix_row";
      if (!(question.columns || []).some((item) => item.id === column)) return "matrix_bad";
    }
  }
  return null;
}

export function validatePage(survey, page, answers, variables) {
  const trace = traceSurvey(survey, answers || {}, variables);
  const visible = new Set(trace.questions.filter((item) => item.pageId === page?.id && item.status === "visible").map((item) => item.id));
  const errors = {};
  for (const question of page?.questions || []) {
    if (!visible.has(question.id)) continue;
    const message = answerError(question, answers?.[question.id]);
    if (message) errors[question.id] = message;
  }
  return errors;
}

export function nextStep(survey, pageId, _startQuestionId, answers, variables) {
  const trace = traceSurvey(survey, answers || {}, variables);
  if (trace.loop && trace.loopFrom === pageId) return { type: "loop" };
  const pages = survey?.pages || [];
  const index = trace.path.findIndex((step) => step.pageId === pageId);
  if (index >= 0) {
    const next = trace.path[index + 1];
    if (next) return { type: "page", pageId: next.pageId, startQuestionId: null };
    if (trace.loop) return { type: "loop" };
    return { type: "end", id: trace.end?.id || "complete" };
  }
  const currentIndex = pages.findIndex((page) => page.id === pageId);
  const upcoming = trace.path.find((step) => pages.findIndex((page) => page.id === step.pageId) > currentIndex);
  if (upcoming) return { type: "page", pageId: upcoming.pageId, startQuestionId: null };
  if (trace.loop) return { type: "loop" };
  return { type: "end", id: trace.end?.id || "complete" };
}

export function walkSurvey(survey, answers, path, variables) {
  const pages = survey?.pages || [];
  if (!pages.length) return { ok: false, error: "chrome.no_questions" };
  if (!Array.isArray(path) || !path.length || path.length > 100) return { ok: false, error: "chrome.bad_path" };
  const trace = traceSurvey(survey, answers || {}, variables);
  if (trace.loop) return { ok: false, error: "chrome.loop_rule" };
  if (!trace.path.length) return { ok: false, error: "chrome.no_questions" };
  const steps = path.map((step) => ({ pageId: step?.pageId }));
  if (steps.some((step) => !step.pageId)) return { ok: false, error: "chrome.bad_path" };
  if (steps[0].pageId !== trace.path[0].pageId) return { ok: false, error: "chrome.bad_start" };
  if (steps.length < trace.path.length) return { ok: false, error: "chrome.not_finished" };
  if (steps.length !== trace.path.length) return { ok: false, error: "chrome.bad_step" };
  for (let index = 0; index < steps.length; index += 1) {
    if (steps[index].pageId !== trace.path[index].pageId) return { ok: false, error: "chrome.bad_step" };
    const page = pages.find((item) => item.id === steps[index].pageId);
    if (!page) return { ok: false, error: "chrome.unknown_page" };
    const errors = validatePage(survey, page, answers || {}, variables);
    if (Object.keys(errors).length) return { ok: false, error: "chrome.fill_required", errors };
  }
  return { ok: true, path: steps, visibleIds: trace.visibleIds, end: trace.end };
}

export function visibleQuestionIds(survey, path, answers, variables) {
  if (answers) return traceSurvey(survey, answers, variables).visibleIds;
  const ids = [];
  for (const step of path || []) {
    const page = (survey.pages || []).find((item) => item.id === step.pageId);
    if (!page) continue;
    for (const question of visibleQuestions(page, step.startQuestionId)) {
      if (!isContentBlock(question.type)) ids.push(question.id);
    }
  }
  return ids;
}

export function operatorsFor(type) {
  if (isContentBlock(type)) return [];
  if (["single", "dropdown", "multi"].includes(type)) return [{ id: "selected", label: "wybrano" }];
  if (["short_text", "long_text", "email", "probe"].includes(type)) {
    return [
      { id: "contains", label: "zawiera" },
      { id: "equals", label: "jest równe" },
      { id: "not_empty", label: "nie jest puste" },
    ];
  }
  if (["rating", "nps", "number"].includes(type)) {
    return [
      { id: "gte", label: "jest co najmniej" },
      { id: "lte", label: "jest co najwyżej" },
      { id: "equals", label: "jest równe" },
    ];
  }
  if (type === "date") {
    return [
      { id: "equals", label: "jest równa" },
      { id: "not_empty", label: "jest uzupełniona" },
    ];
  }
  if (type === "branch") return [{ id: "not_empty", label: "jest uzupełnione" }];
  return [{ id: "not_empty", label: "jest uzupełnione" }];
}

export function formatAnswer(question, value) {
  if (value == null || value === "") return "";
  const label = (id) =>
    question.options?.find((option) => option.id === id)?.label ||
    question.columns?.find((column) => column.id === id)?.label ||
    String(id ?? "");
  if (question.type === "multi") return (Array.isArray(value) ? value : []).map(label).join(", ");
  if (question.type === "ranking") return (Array.isArray(value) ? value : []).map(label).join(" > ");
  if (question.type === "matrix") {
    return (question.rows || [])
      .map((row) => `${row.label}: ${value?.[row.id] ? label(value[row.id]) : "—"}`)
      .join("; ");
  }
  if (question.type === "maxdiff") {
    const rows = Array.isArray(value) ? value : [];
    return maxDiffDesign(question).sets
      .map((_, index) => `Zestaw ${index + 1}: najważniejsze — ${label(rows[index]?.best)}, najmniej ważne — ${label(rows[index]?.worst)}`)
      .join("; ");
  }
  if (question.type === "single" || question.type === "dropdown" || question.type === "branch") return label(value);
  if (isRecording(question.type)) return formatRecording(question, value);
  if (isFile(question.type)) return formatFiles(value);
  if (question.type === "probe") return formatProbe(value);
  return String(value);
}
