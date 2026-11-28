import { maxDiffComplete, maxDiffDesign, maxDiffTouched } from "@/lib/maxdiff";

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

export function isFilled(question, value) {
  if (value == null) return false;
  if (question.type === "multi") return Array.isArray(value) && value.length > 0;
  if (question.type === "ranking") {
    const ids = (question.options || []).map((option) => option.id);
    return Array.isArray(value) && value.length === ids.length && ids.every((id) => value.includes(id));
  }
  if (question.type === "matrix") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    return (question.rows || []).every((row) => value[row.id]);
  }
  if (question.type === "maxdiff") return maxDiffComplete(question, value);
  if (typeof value === "number") return !Number.isNaN(value);
  return String(value).trim() !== "";
}

export function answerError(question, value) {
  if (question.type === "maxdiff") {
    if (!maxDiffTouched(value)) return question.required ? "To pytanie jest wymagane" : null;
    if (!maxDiffComplete(question, value)) return "W każdym zestawie wskaż najważniejszą i najmniej ważną cechę";
    return null;
  }
  const filled = isFilled(question, value);
  if (!filled) return question.required ? "To pytanie jest wymagane" : null;
  if (question.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())) {
    return "Podaj poprawny adres e-mail";
  }
  if (question.type === "number" || question.type === "rating" || question.type === "nps") {
    const number = Number(value);
    if (Number.isNaN(number)) return "Podaj liczbę";
    const min = question.type === "nps" ? 0 : question.type === "rating" ? 1 : question.settings?.min;
    const max = question.type === "nps" ? 10 : question.type === "rating" ? question.settings?.max || 5 : question.settings?.max;
    if (min != null && min !== "" && number < Number(min)) return `Minimalna wartość to ${min}`;
    if (max != null && max !== "" && number > Number(max)) return `Maksymalna wartość to ${max}`;
    if ((question.type === "rating" || question.type === "nps") && !Number.isInteger(number)) return "Wybierz wartość ze skali";
  }
  if (question.type === "single" || question.type === "dropdown") {
    if (!(question.options || []).some((option) => option.id === value)) return "Wybierz opcję z listy";
  }
  if (question.type === "multi") {
    if (!Array.isArray(value) || value.some((id) => !(question.options || []).some((option) => option.id === id))) {
      return "Wybierz opcje z listy";
    }
  }
  if (question.type === "date" && Number.isNaN(Date.parse(value))) return "Podaj datę";
  if (question.type === "ranking") {
    const ids = (question.options || []).map((option) => option.id);
    if (!Array.isArray(value) || value.length !== ids.length || ids.some((id) => !value.includes(id))) {
      return "Ułóż wszystkie pozycje";
    }
  }
  if (question.type === "matrix") {
    for (const row of question.rows || []) {
      const column = value?.[row.id];
      if (!column) return "Oceń każdy wiersz";
      if (!(question.columns || []).some((item) => item.id === column)) return "Nieprawidłowa odpowiedź";
    }
  }
  return null;
}

export function validatePage(page, answers, startQuestionId) {
  const errors = {};
  for (const question of visibleQuestions(page, startQuestionId)) {
    const message = answerError(question, answers?.[question.id]);
    if (message) errors[question.id] = message;
  }
  return errors;
}

function ruleMatches(question, rule, value) {
  if (rule.operator !== "not_empty" && !String(rule.value ?? "").trim()) return false;
  if (rule.operator === "not_empty") return isFilled(question, value);
  if (question.type === "single" || question.type === "dropdown") {
    return rule.operator === "selected" && value === rule.value;
  }
  if (question.type === "multi") {
    return rule.operator === "selected" && Array.isArray(value) && value.includes(rule.value);
  }
  if (["short_text", "long_text", "email"].includes(question.type)) {
    const text = String(value || "").trim().toLowerCase();
    const expected = String(rule.value || "").trim().toLowerCase();
    if (rule.operator === "contains") return expected ? text.includes(expected) : false;
    if (rule.operator === "equals") return text === expected;
  }
  if (["rating", "nps", "number"].includes(question.type)) {
    const number = Number(value);
    const target = Number(rule.value);
    if (Number.isNaN(number) || Number.isNaN(target)) return false;
    if (rule.operator === "gte") return number >= target;
    if (rule.operator === "lte") return number <= target;
    if (rule.operator === "equals") return number === target;
  }
  if (question.type === "date" && rule.operator === "equals") {
    return String(value || "") === String(rule.value || "");
  }
  return false;
}

function destination(survey, rule) {
  if (rule.action === "end") return { type: "end" };
  if (rule.action === "goto_page") {
    const page = (survey.pages || []).find((item) => item.id === rule.targetId);
    if (!page) return null;
    return { type: "page", pageId: page.id, startQuestionId: null };
  }
  if (rule.action === "goto_question") {
    for (const page of survey.pages || []) {
      if ((page.questions || []).some((question) => question.id === rule.targetId)) {
        return { type: "page", pageId: page.id, startQuestionId: rule.targetId };
      }
    }
  }
  return null;
}

function sameStep(left, right) {
  return left.pageId === right.pageId && (left.startQuestionId || null) === (right.startQuestionId || null);
}

export function nextStep(survey, pageId, startQuestionId, answers) {
  const pages = survey?.pages || [];
  const pageIndex = pages.findIndex((page) => page.id === pageId);
  const page = pages[pageIndex];
  if (!page) return { type: "end" };
  const current = { pageId, startQuestionId: startQuestionId || null };
  for (const question of visibleQuestions(page, startQuestionId)) {
    for (const rule of question.logic || []) {
      if (!ruleMatches(question, rule, answers?.[question.id])) continue;
      const target = destination(survey, rule);
      if (!target) continue;
      if (target.type === "end") return target;
      if (sameStep(target, current)) continue;
      return target;
    }
  }
  const next = pages[pageIndex + 1];
  if (!next) return { type: "end" };
  return { type: "page", pageId: next.id, startQuestionId: null };
}

export function walkSurvey(survey, answers, path) {
  const pages = survey?.pages || [];
  if (!pages.length) return { ok: false, error: "Ankieta nie ma pytań" };
  if (!Array.isArray(path) || !path.length || path.length > 100) {
    return { ok: false, error: "Nieprawidłowa ścieżka" };
  }
  const steps = path.map((step) => ({
    pageId: step?.pageId,
    startQuestionId: step?.startQuestionId || null,
  }));
  if (steps[0].pageId !== pages[0].id || steps[0].startQuestionId) {
    return { ok: false, error: "Nieprawidłowy początek ankiety" };
  }
  const seen = new Set();
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    const key = `${step.pageId}:${step.startQuestionId || ""}`;
    if (seen.has(key)) return { ok: false, error: "Reguła tworzy pętlę" };
    seen.add(key);
    const page = pages.find((item) => item.id === step.pageId);
    if (!page) return { ok: false, error: "Nieznana strona" };
    const errors = validatePage(page, answers, step.startQuestionId);
    if (Object.keys(errors).length) return { ok: false, error: "Uzupełnij wymagane pytania", errors };
    const next = nextStep(survey, step.pageId, step.startQuestionId, answers);
    const last = index === steps.length - 1;
    if (last) {
      if (next.type !== "end") return { ok: false, error: "Ankieta nie została ukończona" };
    } else if (
      next.type !== "page" ||
      next.pageId !== steps[index + 1].pageId ||
      (next.startQuestionId || null) !== (steps[index + 1].startQuestionId || null)
    ) {
      return { ok: false, error: "Nieprawidłowe przejście" };
    }
  }
  return { ok: true, path: steps };
}

export function visibleQuestionIds(survey, path) {
  const ids = [];
  for (const step of path) {
    const page = (survey.pages || []).find((item) => item.id === step.pageId);
    if (!page) continue;
    for (const question of visibleQuestions(page, step.startQuestionId)) ids.push(question.id);
  }
  return ids;
}

export function operatorsFor(type) {
  if (["single", "dropdown", "multi"].includes(type)) return [{ id: "selected", label: "wybrano" }];
  if (["short_text", "long_text", "email"].includes(type)) {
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
  if (question.type === "single" || question.type === "dropdown") return label(value);
  return String(value);
}
