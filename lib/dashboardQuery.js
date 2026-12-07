import { translate } from "@/lib/locale";
import { nid } from "@/lib/text";

function intlTag(locale = "en") {
  return locale === "pl" ? "pl-PL" : "en-GB";
}

export const RESPONSE_LIMIT = 20000;
export const DASHBOARD_LIMIT = 40;
export const WIDGET_LIMIT = 24;
export const CLAUSE_LIMIT = 8;

export const VIZ_TYPES = ["kpi", "line", "area", "bar", "barHorizontal", "stackedBar", "donut", "table", "nps", "sentiment"];
export const MEASURE_KINDS = ["count", "duration", "distribution", "nps", "sentiment"];
export const BREAKDOWN_KINDS = ["none", "time", "survey", "collector", "locale", "param", "attribute", "branch", "question", "topic"];
export const RANGE_PRESETS = ["30d", "90d", "12m", "all", "custom"];
export const INTERVALS = ["day", "week", "month"];
const DISTRIBUTION_TYPES = new Set(["single", "dropdown", "multi", "rating", "number"]);
const BREAKDOWN_QUESTION_TYPES = new Set(["single", "dropdown", "multi", "rating", "number", "nps", "branch"]);
const CHOICE_TYPES = new Set(["single", "dropdown", "multi", "branch"]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LOCALE = /^[a-z]{2}(?:-[a-z0-9]{2,8})?$/;
const WIDGET_ID = /^[0-9a-f-]{8,80}$/i;
const BRANCH_ID = /^[A-Za-z0-9_-]{1,40}$/;

const BREAKDOWN_NAMES = {
  time: "time",
  survey: "survey",
  collector: "collector",
  locale: "language",
  param: "hidden field",
  attribute: "attribute",
  branch: "branch",
  question: "question",
  topic: "topic",
};

export function blankWidget(locale = "en") {
  return {
    id: "",
    title: translate(locale, "Response count"),
    size: "sm",
    viz: "kpi",
    query: {
      measure: { kind: "count", surveyId: "", questionId: "", topicId: "" },
      breakdown: { kind: "none", key: "", surveyId: "", questionId: "", interval: "" },
      filters: { surveyIds: [], collectorId: "", locale: "", op: "and", clauses: [] },
    },
  };
}

export function widgetSize(viz) {
  if (viz === "kpi") return "sm";
  if (viz === "table" || viz === "stackedBar") return "lg";
  return "md";
}

export function allowedViz(query) {
  const measure = query?.measure?.kind || "count";
  const breakdown = query?.breakdown?.kind || "none";
  const topic = String(query?.measure?.topicId || "");
  const scalar = breakdown === "none";
  const time = breakdown === "time";
  const category = !scalar && !time;
  const out = new Set();
  if (scalar) out.add("kpi");
  if (scalar || time) out.add("line").add("area");
  if (time || category || (measure === "distribution" && scalar) || (measure === "sentiment" && scalar && !topic) || (measure === "nps" && scalar)) {
    out.add("bar");
    out.add("barHorizontal");
  }
  if ((measure === "distribution" && category) || (measure === "nps" && category) || (measure === "sentiment" && category && breakdown !== "topic" && !topic)) {
    out.add("stackedBar");
  }
  const composition = (measure === "count" && category) || (measure === "distribution" && scalar) || (measure === "nps" && scalar);
  if (composition) out.add("donut");
  if (!scalar || measure === "distribution" || measure === "nps" || (measure === "sentiment" && !topic)) out.add("table");
  if (measure === "nps" && scalar) out.add("nps");
  if (measure === "sentiment" && !topic && (scalar || breakdown === "topic")) out.add("sentiment");
  return VIZ_TYPES.filter((item) => out.has(item));
}

export function defaultViz(query) {
  const allowed = allowedViz(query);
  const measure = query?.measure?.kind || "count";
  const breakdown = query?.breakdown?.kind || "none";
  const topic = String(query?.measure?.topicId || "");
  const prefer = [];
  if (measure === "nps" && breakdown === "none") prefer.push("nps");
  if (measure === "sentiment" && !topic && (breakdown === "none" || breakdown === "topic")) prefer.push("sentiment");
  if (measure === "distribution" && breakdown !== "none" && breakdown !== "time") prefer.push("stackedBar");
  if (measure === "distribution" && breakdown === "none") prefer.push("bar");
  if (breakdown === "time") prefer.push("line");
  if (breakdown === "none") prefer.push("kpi");
  prefer.push("bar", "table", "kpi");
  return prefer.find((item) => allowed.includes(item)) || allowed[0] || "kpi";
}

export function suggestTitle(query, labels = {}, locale = "en") {
  const measure = query?.measure?.kind || "count";
  const breakdown = query?.breakdown?.kind || "none";
  const question = labels.question || translate(locale, "Question");
  const names = {
    count: translate(locale, "Response count"),
    duration: translate(locale, "Average completion time"),
    distribution: question,
    nps: `NPS · ${question}`,
    sentiment: `${translate(locale, "Sentiment")} · ${question}`,
  };
  const base = names[measure] || translate(locale, "Chart");
  if (breakdown === "none") return base;
  const by = labels.breakdown || translate(locale, BREAKDOWN_NAMES[breakdown] || "breakdown");
  return translate(locale, "{base} by {by}", { base, by });
}

export function filterOperators(source = {}) {
  if (source.type === "question") {
    if (CHOICE_TYPES.has(source.questionType)) {
      return [
        { id: "in", value: "options" },
        { id: "not_in", value: "options" },
        { id: "answered", value: "none" },
        { id: "not_answered", value: "none" },
      ];
    }
    if (["rating", "nps", "number"].includes(source.questionType)) {
      return [
        { id: "eq", value: "number" },
        { id: "lt", value: "number" },
        { id: "lte", value: "number" },
        { id: "gt", value: "number" },
        { id: "gte", value: "number" },
        { id: "between", value: "between" },
        { id: "answered", value: "none" },
        { id: "not_answered", value: "none" },
      ];
    }
    return [
      { id: "eq", value: "text" },
      { id: "contains", value: "text" },
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  return [
    { id: "eq", value: "text" },
    { id: "contains", value: "text" },
    { id: "in", value: "texts" },
    { id: "empty", value: "none" },
    { id: "not_empty", value: "none" },
  ];
}

export function formatMetric(value, unit, locale = "en") {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  const number = Number(value);
  const tag = intlTag(locale);
  if (unit === "seconds") {
    const total = Math.max(0, Math.round(number));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    if (hours) return translate(locale, "{hours} h {minutes} min", { hours, minutes });
    if (minutes) return seconds ? translate(locale, "{minutes} min {seconds} s", { minutes, seconds }) : translate(locale, "{minutes} min", { minutes });
    return translate(locale, "{seconds} s", { seconds });
  }
  if (unit === "count") return new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(number);
  return new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(number);
}

export function formatDelta(current, previous, unit, locale = "en") {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous)) return null;
  const diff = current - previous;
  const sign = diff > 0 ? "+" : "";
  const tag = intlTag(locale);
  let text = "";
  if (unit === "seconds") text = `${sign}${Math.round(diff)} s`;
  else if (unit === "nps") text = translate(locale, "{sign}{diff} pts", { sign, diff: Math.round(diff) });
  else if (unit === "count") {
    const rounded = Math.round(diff);
    const pct = previous ? Math.round((diff / Math.abs(previous)) * 100) : null;
    const base = `${sign}${new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(rounded)}`;
    text = pct == null ? base : `${base} (${sign}${pct}%)`;
  } else {
    text = `${sign}${new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(Math.round(diff * 10) / 10)}`;
  }
  return { text, diff };
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function endOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDay(value, end = false) {
  if (!DAY.test(String(value || ""))) return null;
  const [year, month, day] = String(value).split("-").map(Number);
  const date = end ? new Date(year, month - 1, day, 23, 59, 59, 999) : new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function defaultInterval(range) {
  if (!range?.from || !range?.to) return "month";
  const days = (new Date(range.to).getTime() - new Date(range.from).getTime()) / 86400000;
  if (days > 180) return "month";
  if (days > 45) return "week";
  return "day";
}

export function resolveRange(range, now = new Date()) {
  const preset = RANGE_PRESETS.includes(range?.preset) ? range.preset : "30d";
  if (preset === "all") {
    return { preset, from: null, to: null, previousFrom: null, previousTo: null };
  }
  const today = startOfDay(now);
  let from = today;
  let to = endOfDay(now);
  if (preset === "custom") {
    from = parseDay(range?.from) || today;
    to = parseDay(range?.to, true) || endOfDay(now);
    if (from > to) {
      const swap = startOfDay(to);
      to = endOfDay(from);
      from = swap;
    }
  } else if (preset === "90d") {
    from = addDays(today, -89);
  } else if (preset === "12m") {
    from = new Date(today.getFullYear(), today.getMonth() - 11, 1);
  } else {
    from = addDays(today, -29);
  }
  const span = to.getTime() - from.getTime();
  const previousTo = new Date(from.getTime() - 1);
  const previousFrom = new Date(previousTo.getTime() - span);
  return { preset, from, to, previousFrom, previousTo };
}

export function rangeLabel(resolved, locale = "en") {
  if (!resolved?.from || !resolved?.to || resolved.preset === "all") return translate(locale, "All time");
  const format = new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "short", year: "numeric" });
  return `${format.format(resolved.from)} – ${format.format(resolved.to)}`;
}

export function presentRange(stored, resolved, locale = "en") {
  return {
    preset: stored?.preset || resolved?.preset || "30d",
    from: stored?.from || "",
    to: stored?.to || "",
    label: rangeLabel(resolved, locale),
    start: resolved?.from ? dayKey(resolved.from) : "",
    end: resolved?.to ? dayKey(resolved.to) : "",
  };
}

function text(value, max = 200) {
  return String(value ?? "").trim().slice(0, max);
}

function safeKey(value, max = 80) {
  const key = text(value, max);
  if (!key || key === "__proto__" || key === "constructor" || key === "prototype") return "";
  return key;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function average(numbers) {
  if (!numbers.length) return null;
  return round1(numbers.reduce((sum, item) => sum + item, 0) / numbers.length);
}

function catalogQuestion(catalog, surveyId, questionId) {
  return (catalog?.questions || []).find((item) => item.surveyId === surveyId && item.id === questionId) || null;
}

function numberValue(value) {
  const number = typeof value === "number" ? value : Number(String(value ?? "").trim());
  return Number.isFinite(number) ? number : null;
}

function textList(value) {
  const source = Array.isArray(value) ? value : String(value ?? "").split(",");
  const items = [];
  const seen = new Set();
  for (const item of source) {
    const next = text(item, 120).toLowerCase();
    if (!next || seen.has(next)) continue;
    seen.add(next);
    items.push(next);
    if (items.length >= 30) break;
  }
  return items;
}

function optionList(value, allowed) {
  const source = Array.isArray(value) ? value : value == null || value === "" ? [] : [value];
  const items = [];
  const seen = new Set();
  for (const item of source) {
    const id = text(item, 40);
    if (!id || seen.has(id) || (allowed && !allowed.has(id))) continue;
    seen.add(id);
    items.push(id);
    if (items.length >= 50) break;
  }
  return items;
}

export function normalizeRange(input = {}) {
  const preset = RANGE_PRESETS.includes(input?.preset) ? input.preset : "30d";
  if (preset !== "custom") return { range: { preset, from: "", to: "" } };
  const from = text(input.from, 10);
  const to = text(input.to, 10);
  if (!DAY.test(from) || !DAY.test(to) || from > to) return { error: "Enter a date range" };
  return { range: { preset, from, to } };
}

function cleanClause(raw, catalog) {
  const source = raw?.source && typeof raw.source === "object" ? raw.source : {};
  const type = ["question", "param", "attribute", "branch"].includes(source.type) ? source.type : "";
  const operator = text(raw?.operator, 20);
  if (!type || !operator) return { error: "The filter condition is invalid" };
  if (type === "question") {
    const surveyId = safeKey(source.surveyId, 40);
    const id = safeKey(source.id, 80);
    const question = catalogQuestion(catalog, surveyId, id);
    if (!question) return { error: "The filter condition is invalid" };
    const spec = filterOperators({ type: "question", questionType: question.type }).find((item) => item.id === operator);
    if (!spec) return { error: "The filter condition is invalid" };
    let value = "";
    if (spec.value === "none") value = "";
    else if (spec.value === "options") {
      const allowed = question.type === "branch" ? null : new Set((question.options || []).map((option) => String(option.id)));
      const ids = optionList(raw.value, allowed).filter((item) => question.type !== "branch" || BRANCH_ID.test(item));
      if (!ids.length) return { error: "The filter condition is invalid" };
      value = ids;
    } else if (spec.value === "number") {
      value = numberValue(raw.value);
      if (value == null) return { error: "The filter condition is invalid" };
    } else if (spec.value === "between") {
      const bounds = Array.isArray(raw.value) ? raw.value : [];
      const min = numberValue(bounds[0]);
      const max = numberValue(bounds[1]);
      if (min == null || max == null || min > max) return { error: "The filter condition is invalid" };
      value = [min, max];
    } else {
      value = text(raw.value, 200);
      if (!value) return { error: "The filter condition is invalid" };
    }
    return { clause: { source: { type, surveyId, id, questionId: "" }, operator, value } };
  }
  const id = safeKey(source.id, 120);
  if (!id) return { error: "The filter condition is invalid" };
  if (type === "param" && catalog && !(catalog.params || []).some((item) => item.id === id)) return { error: "Choose a hidden field" };
  if (type === "attribute" && catalog && !(catalog.attributes || []).some((item) => item.id === id)) return { error: "Choose an attribute" };
  if (type === "branch" && catalog && !(catalog.branchFields || []).some((item) => item.id === id)) return { error: "Choose a branch field" };
  const spec = filterOperators({ type }).find((item) => item.id === operator);
  if (!spec) return { error: "The filter condition is invalid" };
  let value = "";
  if (spec.value === "none") value = "";
  else if (spec.value === "texts") {
    value = textList(raw.value);
    if (!value.length) return { error: "The filter condition is invalid" };
  } else {
    value = text(raw.value, 200);
    if (!value) return { error: "The filter condition is invalid" };
  }
  const questionId = type === "branch" ? safeKey(source.questionId, 80) : "";
  return { clause: { source: { type, surveyId: safeKey(source.surveyId, 40), id, questionId }, operator, value } };
}

function cleanFilters(raw, catalog) {
  const input = raw && typeof raw === "object" ? raw : {};
  const surveyIds = [];
  for (const item of Array.isArray(input.surveyIds) ? input.surveyIds : []) {
    const id = safeKey(item, 40);
    if (!id) continue;
    if (catalog && !(catalog.surveys || []).some((survey) => survey.id === id)) return { error: "Choose a survey" };
    if (!surveyIds.includes(id)) surveyIds.push(id);
    if (surveyIds.length >= 20) break;
  }
  const collectorId = safeKey(input.collectorId, 40);
  if (collectorId && catalog && !(catalog.collectors || []).some((item) => item.id === collectorId)) return { error: "Choose a collector" };
  const locale = text(input.locale, 12).toLowerCase();
  if (locale && !LOCALE.test(locale)) return { error: "Choose a language" };
  const clauses = [];
  for (const item of Array.isArray(input.clauses) ? input.clauses : []) {
    if (clauses.length >= CLAUSE_LIMIT) return { error: "Too many filter conditions" };
    const cleaned = cleanClause(item, catalog);
    if (cleaned.error) return cleaned;
    clauses.push(cleaned.clause);
  }
  return { filters: { surveyIds, collectorId, locale, op: input.op === "or" && clauses.length ? "or" : "and", clauses } };
}

function cleanQuery(raw, catalog) {
  const measureIn = raw?.measure && typeof raw.measure === "object" ? raw.measure : {};
  const breakdownIn = raw?.breakdown && typeof raw.breakdown === "object" ? raw.breakdown : {};
  const kind = MEASURE_KINDS.includes(measureIn.kind) ? measureIn.kind : "count";
  const measure = {
    kind,
    surveyId: safeKey(measureIn.surveyId, 40),
    questionId: safeKey(measureIn.questionId, 80),
    topicId: safeKey(measureIn.topicId, 80),
  };
  const breakdownKind = BREAKDOWN_KINDS.includes(breakdownIn.kind) ? breakdownIn.kind : "none";
  const breakdown = {
    kind: breakdownKind,
    key: safeKey(breakdownIn.key, 120),
    surveyId: safeKey(breakdownIn.surveyId, 40),
    questionId: safeKey(breakdownIn.questionId, 80),
    interval: INTERVALS.includes(breakdownIn.interval) ? breakdownIn.interval : "",
  };
  if (["distribution", "nps", "sentiment"].includes(kind)) {
    const question = catalogQuestion(catalog, measure.surveyId, measure.questionId);
    if (!question) return { error: "Choose a question" };
    if (kind === "distribution" && !DISTRIBUTION_TYPES.has(question.type)) return { error: "This question cannot be broken down on a chart" };
    if (kind === "nps" && question.type !== "nps") return { error: "Choose an NPS question" };
    if (kind === "sentiment" && !(question.topics || []).length) return { error: "This question has no sentiment topics" };
    if (kind === "sentiment" && measure.topicId && !(question.topics || []).some((topic) => topic.id === measure.topicId)) {
      return { error: "Choose a topic" };
    }
  } else {
    measure.surveyId = "";
    measure.questionId = "";
    measure.topicId = "";
  }
  if (kind !== "sentiment") measure.topicId = "";
  if (breakdown.kind === "param") {
    if (!breakdown.key || (catalog && !(catalog.params || []).some((item) => item.id === breakdown.key))) return { error: "Choose a hidden field" };
  } else if (breakdown.kind === "attribute") {
    if (!breakdown.key || (catalog && !(catalog.attributes || []).some((item) => item.id === breakdown.key))) return { error: "Choose an attribute" };
  } else if (breakdown.kind === "branch") {
    if (!breakdown.key || (catalog && !(catalog.branchFields || []).some((item) => item.id === breakdown.key))) return { error: "Choose a branch field" };
    if (breakdown.questionId) {
      const question = catalogQuestion(catalog, breakdown.surveyId, breakdown.questionId);
      if (!question || question.type !== "branch") return { error: "Choose a branch question" };
    }
  } else if (breakdown.kind === "question") {
    const question = catalogQuestion(catalog, breakdown.surveyId, breakdown.questionId);
    if (!question || !BREAKDOWN_QUESTION_TYPES.has(question.type)) return { error: "Choose a question for the breakdown" };
    if (measure.questionId && measure.surveyId === breakdown.surveyId && measure.questionId === breakdown.questionId) {
      return { error: "Choose a breakdown other than the measured question" };
    }
  } else if (breakdown.kind === "topic") {
    if (kind !== "sentiment" || measure.topicId) return { error: "Sentiment topics use a separate breakdown" };
  }
  if (["question", "topic"].includes(breakdown.kind) && measure.surveyId && breakdown.surveyId && breakdown.surveyId !== measure.surveyId) {
    return { error: "The breakdown must use the same survey" };
  }
  if (breakdown.kind === "branch" && breakdown.questionId && measure.surveyId && breakdown.surveyId && breakdown.surveyId !== measure.surveyId) {
    return { error: "The breakdown must use the same survey" };
  }
  if (!["param", "attribute", "branch"].includes(breakdown.kind)) breakdown.key = breakdown.kind === "question" ? breakdown.questionId : "";
  if (breakdown.kind !== "question" && breakdown.kind !== "branch") {
    breakdown.surveyId = "";
    breakdown.questionId = "";
  }
  if (!["time", "none"].includes(breakdown.kind)) breakdown.interval = "";
  const filters = cleanFilters(raw?.filters, catalog);
  if (filters.error) return filters;
  return { query: { measure, breakdown, filters: filters.filters } };
}

export function normalizeWidget(input, catalog, labels = {}, locale = "en") {
  const cleaned = cleanQuery(input?.query, catalog);
  if (cleaned.error) return cleaned;
  const title = text(input?.title, 120);
  const viz = VIZ_TYPES.includes(input?.viz) && allowedViz(cleaned.query).includes(input.viz) ? input.viz : defaultViz(cleaned.query);
  const id = WIDGET_ID.test(String(input?.id || "")) ? String(input.id) : nid();
  return {
    widget: {
      id,
      title: title || suggestTitle(cleaned.query, labels, locale),
      size: widgetSize(viz),
      viz,
      query: cleaned.query,
    },
  };
}

export function normalizeWidgets(list, catalog) {
  if (!Array.isArray(list)) return { error: "Widgets must be a list" };
  if (list.length > WIDGET_LIMIT) return { error: `Dashboard may have at most ${WIDGET_LIMIT} widgets` };
  const widgets = [];
  const used = new Set();
  for (const item of list) {
    const normalized = normalizeWidget(item, catalog);
    if (normalized.error) return normalized;
    let id = normalized.widget.id;
    if (used.has(id)) id = nid();
    used.add(id);
    widgets.push({ ...normalized.widget, id });
  }
  return { widgets };
}

function indexContext(context) {
  const surveys = new Map((context.surveys || []).map((survey) => [String(survey.id), survey]));
  const questions = new Map();
  for (const survey of context.surveys || []) {
    for (const question of survey.questions || []) questions.set(`${survey.id}:${question.id}`, { ...question, surveyId: String(survey.id) });
  }
  const collectors = new Map((context.collectors || []).map((item) => [String(item.id), item]));
  const branches = new Map((context.branches || []).map((item) => [String(item.id), item]));
  const locales = new Map((context.locales || []).map((item) => [String(item.id), item.label || item.id]));
  return { surveys, questions, collectors, branches, locales };
}

function questionBy(index, surveyId, questionId) {
  if (!surveyId || !questionId) return null;
  return index.questions.get(`${surveyId}:${questionId}`) || null;
}

function measureQuestion(spec, index) {
  return questionBy(index, spec.measure.surveyId, spec.measure.questionId);
}

function answerFor(row, questionId) {
  return (row.answers || []).find((item) => String(item?.questionId || "") === String(questionId)) || null;
}

function choiceIds(answer) {
  if (!answer || answer.value == null || answer.value === "") return [];
  const values = Array.isArray(answer.value) ? answer.value : [answer.value];
  return values.map((item) => String(item)).filter(Boolean);
}

function numericAnswer(answer) {
  const number = Number(answer?.value);
  return Number.isFinite(number) ? number : null;
}

function respondentText(answer) {
  if (!answer) return "";
  if (typeof answer.value === "string") return answer.value;
  const turns = Array.isArray(answer.value?.turns) ? answer.value.turns : [];
  return turns.filter((turn) => turn?.role === "respondent").map((turn) => String(turn?.text || "")).join("\n");
}

function isAnswered(question, answer) {
  if (!question || !answer) return false;
  if (["single", "dropdown", "branch", "short_text", "long_text", "email", "date"].includes(question.type)) {
    return typeof answer.value === "string" && answer.value.trim() !== "";
  }
  if (["rating", "nps", "number"].includes(question.type)) return numericAnswer(answer) != null;
  if (question.type === "multi") return Array.isArray(answer.value) && answer.value.length > 0;
  if (question.type === "probe") return respondentText(answer).trim() !== "";
  return answer.value != null && answer.value !== "";
}

function branchRow(row, questionId, index) {
  const answers = row.answers || [];
  const answer = questionId
    ? answers.find((item) => String(item?.questionId || "") === String(questionId))
    : answers.find((item) => item?.type === "branch");
  if (!answer || answer.value == null || answer.value === "") return null;
  const id = String(answer.value);
  return index.branches.get(id) || { id, name: String(answer.display || id), city: "", street: "", postalCode: "", cells: {} };
}

function branchField(row, breakdown, index) {
  const source = branchRow(row, breakdown.questionId, index);
  if (!source) return "";
  if (["name", "city", "street", "postalCode"].includes(breakdown.key)) return text(source[breakdown.key], 200);
  return text(source.cells?.[breakdown.key], 200);
}

function fieldText(row, clause, index) {
  if (clause.source.type === "param") return text(row.params?.[clause.source.id], 200);
  if (clause.source.type === "attribute") return text(row.attributes?.[clause.source.id], 200);
  if (clause.source.type === "branch") {
    return branchField(row, { key: clause.source.id, questionId: clause.source.questionId }, index);
  }
  return "";
}

function textPass(actual, clause) {
  const value = text(actual, 200).toLowerCase();
  if (clause.operator === "empty") return !value;
  if (clause.operator === "not_empty") return Boolean(value);
  if (clause.operator === "eq") return value === text(clause.value, 200).toLowerCase();
  if (clause.operator === "contains") return value.includes(text(clause.value, 200).toLowerCase());
  if (clause.operator === "in") return (clause.value || []).includes(value);
  return false;
}

function questionPass(row, clause, index) {
  const question = questionBy(index, clause.source.surveyId, clause.source.id);
  const answer = answerFor(row, clause.source.id);
  if (!question) return false;
  if (clause.operator === "answered") return isAnswered(question, answer);
  if (clause.operator === "not_answered") return !isAnswered(question, answer);
  if (CHOICE_TYPES.has(question.type)) {
    const selected = choiceIds(answer);
    const expected = new Set(clause.value || []);
    if (clause.operator === "in") return selected.some((id) => expected.has(id));
    if (clause.operator === "not_in") return selected.length > 0 && selected.every((id) => !expected.has(id));
    return false;
  }
  if (["rating", "nps", "number"].includes(question.type)) {
    const actual = numericAnswer(answer);
    if (actual == null) return false;
    if (clause.operator === "eq") return actual === clause.value;
    if (clause.operator === "lt") return actual < clause.value;
    if (clause.operator === "lte") return actual <= clause.value;
    if (clause.operator === "gt") return actual > clause.value;
    if (clause.operator === "gte") return actual >= clause.value;
    if (clause.operator === "between") return actual >= clause.value[0] && actual <= clause.value[1];
    return false;
  }
  const actual = respondentText(answer).trim().toLowerCase();
  if (clause.operator === "eq") return actual === text(clause.value, 200).toLowerCase();
  if (clause.operator === "contains") return actual.includes(text(clause.value, 200).toLowerCase());
  return false;
}

function clausePass(row, clause, index) {
  if (!clause?.source) return false;
  if (clause.source.type === "question") return questionPass(row, clause, index);
  return textPass(fieldText(row, clause, index), clause);
}

function scopeSurveyId(spec) {
  if (["distribution", "nps", "sentiment"].includes(spec.measure.kind) && spec.measure.surveyId) return spec.measure.surveyId;
  if (["question", "topic"].includes(spec.breakdown.kind) && spec.breakdown.surveyId) return spec.breakdown.surveyId;
  if (spec.breakdown.kind === "branch" && spec.breakdown.questionId && spec.breakdown.surveyId) return spec.breakdown.surveyId;
  return "";
}

function matches(row, spec, index) {
  const surveyId = String(row.surveyId || "");
  const scope = scopeSurveyId(spec);
  if (scope && surveyId !== scope) return false;
  if (spec.filters.surveyIds.length && !spec.filters.surveyIds.includes(surveyId)) return false;
  if (spec.filters.collectorId && String(row.collectorId || "") !== spec.filters.collectorId) return false;
  if (spec.filters.locale && String(row.locale || "").toLowerCase() !== spec.filters.locale) return false;
  if (!spec.filters.clauses.length) return true;
  const checks = spec.filters.clauses.map((clause) => clausePass(row, clause, index));
  return spec.filters.op === "or" ? checks.some(Boolean) : checks.every(Boolean);
}

function mondayOf(date) {
  const start = startOfDay(date);
  const day = start.getDay() || 7;
  return addDays(start, 1 - day);
}

function timePoint(value, interval, locale = "en") {
  const tag = intlTag(locale);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (interval === "month") {
    const start = new Date(date.getFullYear(), date.getMonth(), 1);
    const month = String(start.getMonth() + 1).padStart(2, "0");
    return { id: `${start.getFullYear()}-${month}`, label: new Intl.DateTimeFormat(tag, { month: "short", year: "numeric" }).format(start), order: start.getTime() };
  }
  if (interval === "week") {
    const start = mondayOf(date);
    return { id: dayKey(start), label: new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" }).format(start), order: start.getTime() };
  }
  const start = startOfDay(date);
  return { id: dayKey(start), label: new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" }).format(start), order: start.getTime() };
}

function enumerate(from, to, interval, locale = "en") {
  const tag = intlTag(locale);
  const end = startOfDay(to);
  let cursor = startOfDay(from);
  if (interval === "month") {
    const min = new Date(end.getFullYear(), end.getMonth() - 399, 1);
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    if (cursor < min) cursor = min;
    const buckets = [];
    while (cursor <= end && buckets.length < 400) {
      const month = String(cursor.getMonth() + 1).padStart(2, "0");
      buckets.push({ id: `${cursor.getFullYear()}-${month}`, label: new Intl.DateTimeFormat(tag, { month: "short", year: "numeric" }).format(cursor), order: cursor.getTime() });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return buckets;
  }
  const step = interval === "week" ? 7 : 1;
  if (interval === "week") cursor = mondayOf(cursor);
  const min = addDays(end, -399 * step);
  if (cursor < min) cursor = interval === "week" ? mondayOf(min) : min;
  const buckets = [];
  const last = interval === "week" ? mondayOf(end) : end;
  while (cursor <= last && buckets.length < 400) {
    buckets.push({ id: dayKey(cursor), label: new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" }).format(cursor), order: cursor.getTime() });
    cursor = addDays(cursor, step);
  }
  return buckets;
}

function dataWindow(rows, range) {
  if (range?.from && range?.to) return { from: new Date(range.from), to: new Date(range.to) };
  let min = null;
  let max = null;
  for (const row of rows) {
    const date = new Date(row.completedAt);
    if (Number.isNaN(date.getTime())) continue;
    if (!min || date < min) min = date;
    if (!max || date > max) max = date;
  }
  if (!min || !max) return null;
  return { from: startOfDay(min), to: endOfDay(max) };
}

function tail(item) {
  return item.id === "__empty" || item.id === "__other" || item.id === "__rest";
}

function sortByValue(items) {
  return [...items].sort((a, b) => {
    const order = Number(tail(a)) - Number(tail(b));
    if (order) return order;
    return b.value - a.value || String(a.label).localeCompare(String(b.label), "pl");
  });
}

function withShares(items) {
  const sum = items.reduce((total, item) => total + (Number(item.value) || 0), 0);
  return items.map((item) => ({ ...item, share: sum ? Math.round((item.value / sum) * 1000) / 10 : 0 }));
}

function capCount(items) {
  if (items.length <= 40) return withShares(items);
  const head = items.slice(0, 39);
  const rest = items.slice(39);
  head.push({
    id: "__rest",
    label: "Other",
    value: rest.reduce((sum, item) => sum + item.value, 0),
    count: rest.reduce((sum, item) => sum + (item.count || 0), 0),
  });
  return withShares(head);
}

function presentPoint(item, share) {
  return { id: String(item.id), label: String(item.label || "—"), value: item.value, share: share ? item.share ?? null : null, count: item.count || 0 };
}

function mentionedTopics(row, questionId) {
  const answer = answerFor(row, questionId);
  const topics = [];
  for (const topic of answer?.analysis?.topics || []) {
    if (!topic?.mentioned) continue;
    const score = Number(topic.score);
    if (!Number.isFinite(score)) continue;
    topics.push({ id: String(topic.id || topic.name || ""), name: String(topic.name || topic.id || "Temat"), score: Math.max(-1, Math.min(1, score)) });
  }
  return topics.filter((topic) => topic.id);
}

function topicScore(row, questionId, topicId) {
  const topic = mentionedTopics(row, questionId).find((item) => item.id === topicId);
  return topic ? topic.score : null;
}

function responseSentiment(row, questionId, topicId) {
  if (topicId) return topicScore(row, questionId, topicId);
  const topics = mentionedTopics(row, questionId);
  if (!topics.length) return null;
  return topics.reduce((sum, topic) => sum + topic.score, 0) / topics.length;
}

function npsParts(numbers) {
  if (!numbers.length) return null;
  const promoters = numbers.filter((score) => score >= 9).length;
  const passives = numbers.filter((score) => score >= 7 && score <= 8).length;
  const detractors = numbers.filter((score) => score <= 6).length;
  const total = numbers.length;
  return { score: Math.round((promoters / total - detractors / total) * 100), promoters, passives, detractors, total };
}

function npsNumbers(rows, questionId) {
  const numbers = [];
  for (const row of rows) {
    const number = numericAnswer(answerFor(row, questionId));
    if (number == null) continue;
    numbers.push(number);
  }
  return numbers;
}

function ratingMax(question) {
  return Math.min(10, Math.max(3, Number(question?.settings?.max) || 5));
}

function histogram(rows, question) {
  if (!question) return { items: [], answered: 0, numbers: [], multi: false };
  if (CHOICE_TYPES.has(question.type) && question.type !== "branch") {
    const items = (question.options || []).map((option, index) => ({ id: option.id, label: option.label || option.id, value: 0, count: 0, order: index }));
    let other = 0;
    let answered = 0;
    for (const row of rows) {
      const ids = choiceIds(answerFor(row, question.id));
      if (!ids.length) continue;
      answered += 1;
      for (const id of ids) {
        const match = items.find((item) => item.id === id);
        if (!match) other += 1;
        else {
          match.value += 1;
          match.count += 1;
        }
      }
    }
    if (other) items.push({ id: "__other", label: "Other answer", value: other, count: other, order: 9999 });
    return { items, answered, numbers: [], multi: question.type === "multi" };
  }
  if (question.type === "branch") {
    const counts = new Map();
    let answered = 0;
    for (const row of rows) {
      const ids = choiceIds(answerFor(row, question.id));
      if (!ids.length) continue;
      answered += 1;
      const id = ids[0];
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    const items = [...counts.entries()].map(([id, value]) => ({ id, label: id, value, count: value, order: 0 }));
    return { items, answered, numbers: [], multi: false };
  }
  if (question.type === "rating" || question.type === "nps") {
    const min = question.type === "nps" ? 0 : 1;
    const max = question.type === "nps" ? 10 : ratingMax(question);
    const counts = new Map();
    const numbers = [];
    for (const row of rows) {
      const number = numericAnswer(answerFor(row, question.id));
      if (number == null || number < min || number > max) continue;
      numbers.push(number);
      counts.set(number, (counts.get(number) || 0) + 1);
    }
    const items = [];
    for (let score = min; score <= max; score += 1) {
      const value = counts.get(score) || 0;
      items.push({ id: String(score), label: String(score), value, count: value, order: score });
    }
    return { items, answered: numbers.length, numbers, multi: false };
  }
  if (question.type === "number") {
    const numbers = [];
    for (const row of rows) {
      const number = numericAnswer(answerFor(row, question.id));
      if (number != null) numbers.push(number);
    }
    const counts = new Map();
    for (const number of numbers) counts.set(number, (counts.get(number) || 0) + 1);
    let entries = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    let other = 0;
    if (entries.length > 12) {
      other = entries.slice(12).reduce((sum, item) => sum + item[1], 0);
      entries = entries.slice(0, 12);
    }
    const items = entries
      .sort((a, b) => a[0] - b[0])
      .map(([number, value]) => ({ id: String(number), label: String(number), value, count: value, order: number }));
    if (other) items.push({ id: "__rest", label: "Other", value: other, count: other, order: Number.POSITIVE_INFINITY });
    return { items, answered: numbers.length, numbers, multi: false };
  }
  return { items: [], answered: 0, numbers: [], multi: false };
}

function emptyProfile(unit, caption) {
  return { empty: true, total: null, unit, caption, multi: false, nps: null, histogram: [], sample: 0 };
}

function profile(rows, spec, index) {
  if (spec.measure.kind === "count") {
    return { empty: !rows.length, total: rows.length, unit: "count", caption: "Response count", multi: false, nps: null, histogram: [], sample: rows.length };
  }
  if (spec.measure.kind === "duration") {
    const numbers = rows.map((row) => Number(row.durationMs)).filter((value) => Number.isFinite(value) && value >= 0).map((value) => value / 1000);
    if (!numbers.length) return emptyProfile("seconds", "Average completion time");
    return { empty: false, total: average(numbers), unit: "seconds", caption: "Average completion time", multi: false, nps: null, histogram: [], sample: numbers.length };
  }
  const question = measureQuestion(spec, index);
  if (!question) return emptyProfile(spec.measure.kind === "nps" ? "nps" : spec.measure.kind === "sentiment" ? "score" : "count", "No question");
  if (spec.measure.kind === "nps") {
    const numbers = npsNumbers(rows, question.id).filter((score) => score >= 0 && score <= 10);
    const nps = npsParts(numbers);
    if (!nps) return emptyProfile("nps", "NPS");
    const histogramItems = [
      { id: "detractors", label: "Detractors", value: nps.detractors, count: nps.detractors, order: 0 },
      { id: "passives", label: "Passives", value: nps.passives, count: nps.passives, order: 1 },
      { id: "promoters", label: "Promoters", value: nps.promoters, count: nps.promoters, order: 2 },
    ];
    return { empty: false, total: nps.score, unit: "nps", caption: "NPS", multi: false, nps, histogram: histogramItems, sample: nps.total };
  }
  if (spec.measure.kind === "sentiment") {
    const topicId = spec.measure.topicId;
    if (topicId) {
      const scores = rows.map((row) => topicScore(row, question.id, topicId)).filter((score) => score != null);
      if (!scores.length) return emptyProfile("score", "Sentiment");
      return { empty: false, total: average(scores), unit: "score", caption: "Sentiment", multi: false, nps: null, histogram: [], sample: scores.length };
    }
    const defined = question.topics || [];
    const buckets = new Map(defined.map((topic, order) => [topic.id, { id: topic.id, label: topic.name, sum: 0, count: 0, order }]));
    const means = [];
    for (const row of rows) {
      const topics = mentionedTopics(row, question.id);
      if (!topics.length) continue;
      means.push(topics.reduce((sum, topic) => sum + topic.score, 0) / topics.length);
      for (const topic of topics) {
        if (!buckets.has(topic.id)) buckets.set(topic.id, { id: topic.id, label: topic.name, sum: 0, count: 0, order: buckets.size });
        const bucket = buckets.get(topic.id);
        bucket.sum += topic.score;
        bucket.count += 1;
      }
    }
    const histogramItems = [...buckets.values()]
      .filter((bucket) => bucket.count)
      .map((bucket) => ({ id: bucket.id, label: bucket.label, value: round1(bucket.sum / bucket.count), count: bucket.count, share: null, order: bucket.order }));
    if (!histogramItems.length) return emptyProfile("score", "Sentiment");
    return { empty: false, total: average(means), unit: "score", caption: "Sentiment", multi: false, nps: null, histogram: histogramItems, sample: means.length };
  }
  const built = histogram(rows, question);
  if (!built.answered) return emptyProfile(built.numbers.length || question.type === "rating" || question.type === "number" ? "number" : "count", question.type === "rating" || question.type === "number" ? "Average" : "Answers");
  if (question.type === "rating" || question.type === "number") {
    return { empty: false, total: average(built.numbers), unit: "number", caption: "Average", multi: false, nps: null, histogram: built.items, sample: built.answered };
  }
  return { empty: false, total: built.answered, unit: "count", caption: "Answers", multi: built.multi, nps: null, histogram: built.items, sample: built.answered };
}

function breakdownKeys(row, breakdown, index) {
  if (breakdown.kind === "survey") {
    const survey = index.surveys.get(String(row.surveyId || ""));
    const id = String(row.surveyId || "");
    return [{ id: id || "__empty", label: survey?.title || id || "(none)", order: 0 }];
  }
  if (breakdown.kind === "collector") {
    const id = String(row.collectorId || "");
    const collector = index.collectors.get(id);
    return [{ id: id || "__empty", label: collector?.name || (id ? "Collector" : "(none)"), order: 0 }];
  }
  if (breakdown.kind === "locale") {
    const id = String(row.locale || "").toLowerCase();
    return [{ id: id || "__empty", label: id ? index.locales.get(id) || id : "(none)", order: 0 }];
  }
  if (breakdown.kind === "param" || breakdown.kind === "attribute") {
    const source = breakdown.kind === "param" ? row.params : row.attributes;
    const value = text(source?.[breakdown.key], 120);
    return [{ id: value || "__empty", label: value || "(none)", order: 0 }];
  }
  if (breakdown.kind === "branch") {
    const value = branchField(row, breakdown, index);
    return [{ id: value || "__empty", label: value || "(none)", order: 0 }];
  }
  if (breakdown.kind === "question") {
    const question = questionBy(index, breakdown.surveyId, breakdown.questionId);
    if (!question) return [{ id: "__empty", label: "(none)", order: 9999 }];
    if (CHOICE_TYPES.has(question.type)) {
      const ids = choiceIds(answerFor(row, question.id));
      if (!ids.length) return [{ id: "__empty", label: "(none)", order: 9999 }];
      return ids.map((id) => {
        if (question.type === "branch") {
          const branch = index.branches.get(id);
          const answer = answerFor(row, question.id);
          return { id, label: branch?.label || branch?.name || answer?.display || id, order: 0 };
        }
        const option = (question.options || []).find((item) => item.id === id);
        if (!option) return { id: "__other", label: "Other answer", order: 10000 };
        return { id, label: option.label || id, order: (question.options || []).findIndex((item) => item.id === id) };
      });
    }
    const number = numericAnswer(answerFor(row, question.id));
    if (number == null) return [{ id: "__empty", label: "(none)", order: 9999 }];
    return [{ id: String(number), label: String(number), order: number }];
  }
  return [{ id: "__all", label: "All", order: 0 }];
}

function pickInterval(spec, range) {
  if (spec.breakdown.kind === "time" && INTERVALS.includes(spec.breakdown.interval)) return spec.breakdown.interval;
  if (INTERVALS.includes(spec.breakdown.interval) && spec.breakdown.kind === "none") return spec.breakdown.interval;
  return defaultInterval(range);
}

function groupRows(rows, keysFor) {
  const groups = new Map();
  for (const row of rows) {
    for (const key of keysFor(row)) {
      if (!groups.has(key.id)) groups.set(key.id, { ...key, rows: [] });
      groups.get(key.id).rows.push(row);
    }
  }
  return [...groups.values()];
}

function seriesFromGroups(groups, spec, index, { scale = false } = {}) {
  const items = [];
  for (const group of groups) {
    const built = profile(group.rows, spec, index);
    if (built.empty && spec.measure.kind !== "count") continue;
    items.push({ id: group.id, label: group.label, value: built.empty ? 0 : built.total, count: built.sample || 0, order: group.order, share: null });
  }
  const ordered = scale ? [...items].sort((a, b) => a.order - b.order) : sortByValue(items);
  const counted = spec.measure.kind === "count" || (spec.measure.kind === "distribution" && builtUnit(spec, index) === "count");
  if (counted) return capCount(ordered).map((item) => presentPoint(item, true));
  return ordered.slice(0, 40).map((item) => presentPoint(item, false));
}

function builtUnit(spec, index) {
  if (spec.measure.kind === "duration") return "seconds";
  if (spec.measure.kind === "nps") return "nps";
  if (spec.measure.kind === "sentiment") return "score";
  if (spec.measure.kind === "distribution") {
    const question = measureQuestion(spec, index);
    if (question && (question.type === "rating" || question.type === "number")) return "number";
  }
  return "count";
}

function fillTrend(rows, spec, index, range, locale = "en") {
  const interval = pickInterval(spec, range);
  const groups = groupRows(rows, (row) => {
    const point = timePoint(row.completedAt, interval, locale);
    return point ? [point] : [];
  });
  const byId = new Map();
  for (const group of groups) {
    const built = profile(group.rows, spec, index);
    byId.set(group.id, built.empty ? null : built.total);
  }
  const window = dataWindow(rows, range);
  const unit = profile(rows, spec, index).unit;
  const fillZero = unit === "count";
  if (!window) return [];
  return enumerate(window.from, window.to, interval, locale).map((bucket) => {
    const value = byId.has(bucket.id) ? byId.get(bucket.id) : fillZero ? 0 : null;
    return { id: bucket.id, label: bucket.label, value, count: value == null ? 0 : 1, share: null };
  });
}

function sharesIfCount(items, unit) {
  if (unit !== "count") return items;
  return withShares(items).map((item) => presentPoint(item, true));
}

function stackOf(categories, series) {
  if (!categories.length || !series.length) return null;
  const limited = categories.length > 12 ? categories.slice(0, 11) : categories;
  let next = limited;
  if (categories.length > 12) {
    const rest = categories.slice(11);
    const counts = new Map();
    for (const category of rest) {
      for (const [id, value] of category.counts) counts.set(id, (counts.get(id) || 0) + value);
    }
    next = [...limited, { id: "__rest", label: "Other", counts }];
  }
  return {
    categories: next.map((category) => ({ id: category.id, label: category.label })),
    series: series.map((item) => ({ id: item.id, label: item.label, values: next.map((category) => category.counts.get(item.id) || 0) })),
  };
}

function stacked(rows, spec, index) {
  const kind = spec.breakdown.kind;
  if (["none", "time", "topic"].includes(kind)) return null;
  const question = measureQuestion(spec, index);
  if (spec.measure.kind === "distribution" && question) {
    const series = (histogram([], question).items || []).filter((item) => item.id !== "__rest").map((item) => ({ id: item.id, label: item.label }));
    if (question.type === "number") {
      const seen = new Map();
      for (const row of rows) {
        const number = numericAnswer(answerFor(row, question.id));
        if (number == null) continue;
        seen.set(String(number), (seen.get(String(number)) || 0) + 1);
      }
      const top = [...seen.entries()].sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0])).slice(0, 12);
      series.length = 0;
      for (const [id] of top.sort((a, b) => Number(a[0]) - Number(b[0]))) series.push({ id, label: id });
    }
    const categories = new Map();
    for (const row of rows) {
      const selected = question.type === "rating" || question.type === "number" || question.type === "nps"
        ? [numericAnswer(answerFor(row, question.id))].filter((value) => value != null).map(String)
        : choiceIds(answerFor(row, question.id));
      if (!selected.length) continue;
      for (const key of breakdownKeys(row, spec.breakdown, index)) {
        if (!categories.has(key.id)) categories.set(key.id, { ...key, counts: new Map(), total: 0 });
        const category = categories.get(key.id);
        category.total += 1;
        for (const id of selected) category.counts.set(id, (category.counts.get(id) || 0) + 1);
      }
    }
    const list = sortByValue([...categories.values()].map((category) => ({ ...category, value: category.total })));
    return stackOf(list, series);
  }
  if (spec.measure.kind === "nps" && question) {
    const series = [
      { id: "detractors", label: "Detractors" },
      { id: "passives", label: "Passives" },
      { id: "promoters", label: "Promoters" },
    ];
    const categories = new Map();
    for (const row of rows) {
      const score = numericAnswer(answerFor(row, question.id));
      if (score == null || score < 0 || score > 10) continue;
      const band = score >= 9 ? "promoters" : score >= 7 ? "passives" : "detractors";
      for (const key of breakdownKeys(row, spec.breakdown, index)) {
        if (!categories.has(key.id)) categories.set(key.id, { ...key, counts: new Map(), total: 0 });
        const category = categories.get(key.id);
        category.total += 1;
        category.counts.set(band, (category.counts.get(band) || 0) + 1);
      }
    }
    const list = sortByValue([...categories.values()].map((category) => ({ ...category, value: category.total })));
    return stackOf(list, series);
  }
  if (spec.measure.kind === "sentiment" && question && !spec.measure.topicId) {
    const series = (question.topics || []).map((topic) => ({ id: topic.id, label: topic.name }));
    const categories = new Map();
    for (const row of rows) {
      const topics = mentionedTopics(row, question.id);
      if (!topics.length) continue;
      for (const key of breakdownKeys(row, spec.breakdown, index)) {
        if (!categories.has(key.id)) categories.set(key.id, { ...key, counts: new Map(), total: 0 });
        const category = categories.get(key.id);
        category.total += 1;
        for (const topic of topics) {
          if (!series.some((item) => item.id === topic.id)) series.push({ id: topic.id, label: topic.name });
          category.counts.set(topic.id, (category.counts.get(topic.id) || 0) + 1);
        }
      }
    }
    const list = sortByValue([...categories.values()].map((category) => ({ ...category, value: category.total })));
    return stackOf(list, series);
  }
  return null;
}

function warningFor(spec, index) {
  if (!["distribution", "nps", "sentiment"].includes(spec.measure.kind)) return "";
  if (!measureQuestion(spec, index)) return "That question is no longer in the survey";
  return "";
}

function interpret(query) {
  const measureIn = query?.measure || {};
  const breakdownIn = query?.breakdown || {};
  const filtersIn = query?.filters || {};
  return {
    measure: {
      kind: MEASURE_KINDS.includes(measureIn.kind) ? measureIn.kind : "count",
      surveyId: safeKey(measureIn.surveyId, 40),
      questionId: safeKey(measureIn.questionId, 80),
      topicId: safeKey(measureIn.topicId, 80),
    },
    breakdown: {
      kind: BREAKDOWN_KINDS.includes(breakdownIn.kind) ? breakdownIn.kind : "none",
      key: safeKey(breakdownIn.key, 120),
      surveyId: safeKey(breakdownIn.surveyId, 40),
      questionId: safeKey(breakdownIn.questionId, 80),
      interval: INTERVALS.includes(breakdownIn.interval) ? breakdownIn.interval : "",
    },
    filters: {
      surveyIds: [...new Set((filtersIn.surveyIds || []).map((id) => safeKey(id, 40)).filter(Boolean))].slice(0, 20),
      collectorId: safeKey(filtersIn.collectorId, 40),
      locale: text(filtersIn.locale, 12).toLowerCase(),
      op: filtersIn.op === "or" ? "or" : "and",
      clauses: Array.isArray(filtersIn.clauses) ? filtersIn.clauses.slice(0, CLAUSE_LIMIT) : [],
    },
  };
}

export function runDashboardQuery({ responses = [], previous = [], query, context = {}, range, truncated = false, locale = "en" } = {}) {
  const spec = interpret(query);
  const index = indexContext(context);
  const warning = warningFor(spec, index);
  const current = responses.filter((row) => matches(row, spec, index));
  const prior = (previous || []).filter((row) => matches(row, spec, index));
  const built = profile(current, spec, index);
  const base = {
    truncated: Boolean(truncated),
    warning,
    breakdown: spec.breakdown.kind,
    measure: spec.measure.kind,
    unit: built.unit,
    caption: built.caption,
    multi: Boolean(built.multi),
  };
  if (built.empty) {
    return { ...base, empty: true, total: null, previous: null, sparkline: [], items: [], stacked: null, nps: null };
  }
  const priorBuilt = profile(prior, spec, index);
  const trend = fillTrend(current, spec, index, range, locale);
  const sparkline = trend.map((point) => ({ label: point.label, value: point.value }));
  let items = [];
  if (spec.breakdown.kind === "time") {
    items = sharesIfCount(trend, built.unit);
  } else if (spec.breakdown.kind === "none" || spec.breakdown.kind === "topic") {
    const question = measureQuestion(spec, index);
    const keepOrder = spec.measure.kind === "nps" || spec.measure.kind === "sentiment" || ["rating", "number", "nps"].includes(question?.type) || CHOICE_TYPES.has(question?.type);
    const ordered = keepOrder ? built.histogram : sortByValue(built.histogram);
    const counted = built.unit === "count" || spec.measure.kind === "nps";
    items = counted ? capCount(ordered).map((item) => presentPoint(item, true)) : ordered.map((item) => presentPoint(item, false));
  } else {
    const question = spec.breakdown.kind === "question" ? questionBy(index, spec.breakdown.surveyId, spec.breakdown.questionId) : null;
    const groups = groupRows(current, (row) => breakdownKeys(row, spec.breakdown, index));
    items = seriesFromGroups(groups, spec, index, { scale: question && ["rating", "number", "nps"].includes(question.type) });
  }
  const breakdownQuestion = spec.breakdown.kind === "question" ? questionBy(index, spec.breakdown.surveyId, spec.breakdown.questionId) : null;
  return {
    ...base,
    multi: Boolean(built.multi || breakdownQuestion?.type === "multi"),
    empty: false,
    total: built.total,
    previous: priorBuilt.empty ? null : priorBuilt.total,
    sparkline,
    items,
    stacked: stacked(current, spec, index),
    nps: built.nps,
  };
}
