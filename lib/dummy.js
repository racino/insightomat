import { isFile } from "@/lib/files";
import { isContentBlock } from "@/lib/labels";
import { answerError, formatAnswer, isFilled, listQuestions, traceSurvey } from "@/lib/logic";
import { maxDiffDesign } from "@/lib/maxdiff";
import { captureQueryParams } from "@/lib/params";
import { sanitizeProbeAnswer } from "@/lib/probe";
import { isRecording } from "@/lib/recording";

export const DUMMY_POOL_SIZE = 12;
export const DUMMY_MIN_POOL = 4;
export const DUMMY_MAX_COUNT = 10000;
export const DUMMY_INSERT_BATCH = 1000;
export const DUMMY_SKIP_CHANCE = 0.3;
export const OPEN_ANSWER_TYPES = new Set(["short_text", "long_text", "probe"]);

const ATTEMPTS = 8;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function parseDay(value, endOfDay) {
  if (!DAY.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function completionRange(from, to) {
  const startText = String(from ?? "").trim();
  const endText = String(to ?? "").trim();
  if (!startText && !endText) return { ok: true, range: null };
  if (!startText || !endText) return { ok: false, error: "Podaj obie daty albo żadnej" };
  const start = parseDay(startText, false);
  const end = parseDay(endText, true);
  if (!start || !end) return { ok: false, error: "Podaj daty w formacie RRRR-MM-DD" };
  if (start > end) return { ok: false, error: "Data od nie może być późniejsza niż data do" };
  return { ok: true, range: { start: start.getTime(), end: end.getTime() } };
}

function completedAtFor(range, random) {
  if (!range) return new Date();
  const span = range.end - range.start;
  const offset = Math.floor(Number(random()) * (span + 1));
  if (!Number.isFinite(offset) || offset < 0) return new Date(range.start);
  return new Date(range.start + Math.min(span, offset));
}

function skipsType(type) {
  return isContentBlock(type) || isRecording(type) || isFile(type);
}

function labelOf(question) {
  const title = String(question?.title || "pytanie").replace(/\s+/g, " ").trim();
  return title.slice(0, 80) || "pytanie";
}

function indexOf(length, random) {
  if (length < 1) return 0;
  const scaled = Math.floor(Number(random()) * length);
  if (!Number.isFinite(scaled) || scaled <= 0) return 0;
  return Math.min(length - 1, scaled);
}

function shuffle(items, random) {
  const next = [...items];
  for (let cursor = next.length - 1; cursor > 0; cursor -= 1) {
    const swap = indexOf(cursor + 1, random);
    const current = next[cursor];
    next[cursor] = next[swap];
    next[swap] = current;
  }
  return next;
}

function optionIds(question) {
  return (question.options || []).map((option) => String(option?.id || "")).filter(Boolean);
}

function randomNumber(question, random) {
  const settings = question.settings || {};
  const hasMin = settings.min != null && settings.min !== "" && Number.isFinite(Number(settings.min));
  const hasMax = settings.max != null && settings.max !== "" && Number.isFinite(Number(settings.max));
  const min = hasMin ? Number(settings.min) : 1;
  const max = hasMax ? Number(settings.max) : hasMin ? min + 100 : 100;
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const value = lo + Number(random()) * (hi - lo);
  if (!Number.isFinite(value)) return lo;
  if (Number.isInteger(lo) && Number.isInteger(hi)) return Math.min(hi, Math.max(lo, Math.round(value)));
  return Math.min(hi, Math.max(lo, Math.round(value * 100) / 100));
}

function randomDate(random) {
  const date = new Date(Date.UTC(2024, 0, 1));
  date.setUTCDate(date.getUTCDate() + Math.floor(Number(random()) * 730));
  return date.toISOString().slice(0, 10);
}

function randomValue(question, pools, random) {
  const type = question.type;
  const ids = optionIds(question);
  if (type === "single" || type === "dropdown" || type === "branch") {
    if (!ids.length) return null;
    return ids[indexOf(ids.length, random)];
  }
  if (type === "multi") {
    if (!ids.length) return null;
    const chosen = ids.filter(() => random() < 0.5);
    return chosen.length ? chosen : [ids[indexOf(ids.length, random)]];
  }
  if (type === "rating") {
    const max = Math.max(1, Math.round(Number(question.settings?.max) || 5));
    return 1 + indexOf(max, random);
  }
  if (type === "nps") return indexOf(11, random);
  if (type === "matrix") {
    const columns = (question.columns || []).map((column) => String(column?.id || "")).filter(Boolean);
    const rows = question.rows || [];
    if (!columns.length || !rows.length) return null;
    const value = {};
    for (const row of rows) {
      if (!row?.id) return null;
      value[row.id] = columns[indexOf(columns.length, random)];
    }
    return value;
  }
  if (type === "ranking") {
    if (!ids.length) return null;
    return shuffle(ids, random);
  }
  if (type === "maxdiff") {
    const { sets } = maxDiffDesign(question);
    if (!sets.length || sets.some((set) => set.length < 2)) return null;
    return sets.map((set) => {
      const order = shuffle(set, random);
      return { best: order[0], worst: order[1] };
    });
  }
  if (type === "email") return `osoba${Math.floor(Number(random()) * 100000)}@example.com`;
  if (type === "number") return randomNumber(question, random);
  if (type === "date") return randomDate(random);
  if (OPEN_ANSWER_TYPES.has(type)) {
    const pool = (pools?.[question.id] || []).map((item) => String(item || "").trim()).filter(Boolean);
    if (!pool.length) return null;
    return pool[indexOf(pool.length, random)];
  }
  return null;
}

export function openQuestions(survey) {
  return listQuestions(survey).filter((question) => OPEN_ANSWER_TYPES.has(question.type));
}

export function hiddenFields(survey) {
  return (survey?.variables || []).filter((item) => item?.id && item?.param && item.type !== "score" && item.type !== "assign");
}

function visitClauses(node, visit) {
  if (!node || typeof node !== "object") return;
  if (node.source) visit(node);
  for (const clause of node.clauses || []) visitClauses(clause, visit);
}

function seedValues(survey, variableId) {
  const found = [];
  const add = (value) => {
    const text = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 180);
    if (!text || found.includes(text)) return;
    found.push(text);
  };
  const visit = (clause) => {
    if (clause?.source?.type !== "variable" || clause.source.id !== variableId) return;
    if (!["eq", "neq", "contains", "in", "not_in"].includes(clause.operator)) return;
    if (Array.isArray(clause.value)) clause.value.forEach(add);
    else add(clause.value);
  };
  for (const page of survey?.pages || []) {
    visitClauses(page.displayCondition, visit);
    for (const jump of page.jumps || []) visitClauses(jump.when, visit);
    for (const question of page.questions || []) visitClauses(question.displayCondition, visit);
  }
  for (const variable of survey?.variables || []) {
    for (const item of variable.cases || []) visitClauses(item.when, visit);
  }
  return found;
}

function fieldPool(survey, field, pools) {
  const merged = [];
  const add = (value) => {
    const text = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 180);
    if (!text || merged.includes(text)) return;
    merged.push(text);
  };
  for (const value of seedValues(survey, field.id)) add(value);
  for (const value of pools?.[field.id] || []) add(value);
  return merged.slice(0, DUMMY_POOL_SIZE);
}

function sampleHiddenParams(survey, pools, random) {
  const params = {};
  for (const field of hiddenFields(survey)) {
    const list = fieldPool(survey, field, pools);
    if (!list.length) {
      const name = String(field.name || field.param).replace(/\s+/g, " ").trim().slice(0, 80) || "pole ukryte";
      return { ok: false, error: `Nie udało się wylosować pola ukrytego „${name}”` };
    }
    params[field.param] = list[indexOf(list.length, random)];
  }
  return { ok: true, params };
}

export function sampleResponse(survey, pools = {}, random = Math.random) {
  const hidden = sampleHiddenParams(survey, pools, random);
  if (!hidden.ok) return hidden;
  const variables = { params: hidden.params };
  const questions = listQuestions(survey);
  const byId = new Map(questions.map((question) => [question.id, question]));
  const answers = {};
  for (const question of questions) {
    if (!question?.id || skipsType(question.type)) continue;
    const trace = traceSurvey(survey, answers, variables);
    if (trace.loop) return { ok: false, error: "Nie udało się wylosować odpowiedzi, bo reguły przejścia się zapętliły" };
    if (!trace.visibleIds.includes(question.id)) continue;
    if (!question.required && random() < DUMMY_SKIP_CHANCE) continue;
    const value = randomValue(question, pools, random);
    if (!isFilled(question, value) || answerError(question, value)) {
      if (!question.required) continue;
      return { ok: false, error: `Nie udało się wylosować odpowiedzi na pytanie „${labelOf(question)}”` };
    }
    answers[question.id] = value;
  }

  const trace = traceSurvey(survey, answers, variables);
  if (trace.loop) return { ok: false, error: "Nie udało się wylosować odpowiedzi, bo reguły przejścia się zapętliły" };
  if (!trace.path.length) return { ok: false, error: "Nie udało się wylosować odpowiedzi" };
  const kept = {};
  for (const id of trace.visibleIds) {
    const question = byId.get(id);
    if (!question || skipsType(question.type)) continue;
    const value = Object.prototype.hasOwnProperty.call(answers, id) ? answers[id] : undefined;
    if (answerError(question, value)) {
      return { ok: false, error: `Nie udało się wylosować odpowiedzi na pytanie „${labelOf(question)}”` };
    }
    if (isFilled(question, value)) kept[id] = value;
  }
  return { ok: true, answers: kept, path: trace.path, visibleIds: trace.visibleIds, params: captureQueryParams(hidden.params) };
}

function storedValue(question, value) {
  if (question.type === "probe") return sanitizeProbeAnswer(value);
  if (typeof value === "string") return value.slice(0, 5000);
  return value;
}

function storedAnswers(questions, sample) {
  const answers = [];
  for (const id of sample.visibleIds) {
    if (!Object.prototype.hasOwnProperty.call(sample.answers, id)) continue;
    const question = questions.get(id);
    if (!question) continue;
    const value = storedValue(question, sample.answers[id]);
    if (value == null || value === "") continue;
    answers.push({
      questionId: question.id,
      type: question.type,
      title: question.title || "",
      value,
      display: formatAnswer(question, value),
    });
  }
  return answers;
}

export function responseDrafts(survey, pools, count, random = Math.random, dates = null) {
  const total = Math.round(Number(count));
  if (!Number.isInteger(total) || total < 1 || total > DUMMY_MAX_COUNT) {
    return { ok: false, error: `Podaj liczbę od 1 do ${DUMMY_MAX_COUNT}` };
  }
  const period = completionRange(dates?.from, dates?.to);
  if (!period.ok) return { ok: false, error: period.error };
  const questions = new Map(listQuestions(survey).map((question) => [question.id, question]));
  const drafts = [];
  let failure = "Nie udało się wylosować odpowiedzi";
  for (let row = 0; row < total; row += 1) {
    let sample = null;
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const next = sampleResponse(survey, pools, random);
      if (next.ok) {
        sample = next;
        break;
      }
      failure = next.error || failure;
    }
    if (!sample) return { ok: false, error: failure };
    const completedAt = completedAtFor(period.range, random);
    const durationMs = 20000 + Math.floor(Number(random()) * 160001);
    drafts.push({
      answers: storedAnswers(questions, sample),
      params: sample.params || {},
      path: sample.path,
      startedAt: new Date(completedAt.getTime() - durationMs),
      completedAt,
      durationMs,
      status: "completed",
      source: "dummy",
    });
  }
  return { ok: true, drafts };
}
