import { isContentBlock } from "@/lib/labels";
import { maxDiffComplete } from "@/lib/maxdiff";
import { probeFilled, respondentUtterances } from "@/lib/probe";
import { fileFilled, isFile } from "@/lib/files";
import { isRecording, recordingFilled } from "@/lib/recording";

// Kolejność oceny, wspólna dla respondenta, zapisu i podglądu:
// 1. Bramka strony. Fałsz pomija stronę i nie uruchamia jej skoków.
// 2. Widoczność pytań od góry do dołu. Ukryta odpowiedź nie liczy się dalej.
// 3. Skoki strony po kolei. Pierwsza pasująca reguła wygrywa.
// 4. Brak skoku oznacza następną stronę. Pusta strona nie jest pokazywana, ale jej skoki są liczone.
// Pytanie ukryte albo nieosiągalne daje fałsz, poza operatorem not_answered.
// Brakujące pytanie i brakująca zmienna dają fałsz także dla not_answered.

const TEXT_TYPES = new Set(["short_text", "long_text", "email", "probe"]);
const NUMBER_TYPES = new Set(["rating", "nps", "number"]);
const ORDERED_TYPES = new Set(["rating", "nps", "number", "date"]);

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
  if (isRecording(question.type)) return recordingFilled(value);
  if (isFile(question.type)) return fileFilled(value);
  if (question.type === "probe") return probeFilled(value);
  if (typeof value === "number") return !Number.isNaN(value);
  return String(value).trim() !== "";
}

function copyPages(survey) {
  return JSON.parse(JSON.stringify(survey?.pages || []));
}

function isLegacyRule(rule) {
  return Boolean(rule && typeof rule === "object" && typeof rule.action === "string");
}

function findQuestion(pages, id) {
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const questions = pages[pageIndex].questions || [];
    const questionIndex = questions.findIndex((question) => question.id === id);
    if (questionIndex >= 0) {
      return { pageIndex, questionIndex, page: pages[pageIndex], question: questions[questionIndex] };
    }
  }
  return null;
}

function legacyValue(question, rule) {
  if (NUMBER_TYPES.has(question.type)) return Number(rule.value);
  return rule.value == null ? "" : String(rule.value);
}

function legacyClause(question, rule) {
  const source = { type: "question", id: question.id };
  if (rule.operator === "selected") return { id: `${rule.id}:when`, source, operator: "in", value: [String(rule.value)] };
  if (rule.operator === "equals") return { id: `${rule.id}:when`, source, operator: "eq", value: legacyValue(question, rule) };
  if (rule.operator === "contains") return { id: `${rule.id}:when`, source, operator: "contains", value: String(rule.value ?? "") };
  if (rule.operator === "gte" || rule.operator === "lte") {
    return { id: `${rule.id}:when`, source, operator: rule.operator, value: Number(rule.value) };
  }
  if (rule.operator === "not_empty") return { id: `${rule.id}:when`, source, operator: "answered", value: "" };
  return null;
}

function notAnswered(question, ruleId) {
  return { id: `${ruleId}:empty`, source: { type: "question", id: question.id }, operator: "not_answered", value: "" };
}

function negateLegacy(question, rule) {
  const source = { type: "question", id: question.id };
  if (rule.operator === "selected") {
    return { id: `${rule.id}:not`, source, operator: "not_in", value: [String(rule.value)] };
  }
  if (rule.operator === "not_empty") return notAnswered(question, rule.id);
  if (rule.operator === "equals" && ORDERED_TYPES.has(question.type)) {
    return {
      op: "or",
      clauses: [notAnswered(question, rule.id), { id: `${rule.id}:neq`, source, operator: "neq", value: legacyValue(question, rule) }],
    };
  }
  if (rule.operator === "gte" || rule.operator === "lte") {
    const operator = rule.operator === "gte" ? "lt" : "gt";
    return {
      op: "or",
      clauses: [notAnswered(question, rule.id), { id: `${rule.id}:${operator}`, source, operator, value: Number(rule.value) }],
    };
  }
  return null;
}

function andCondition(existing, piece) {
  if (!existing?.clauses?.length) {
    if (piece.op && Array.isArray(piece.clauses)) return piece;
    return { op: "and", clauses: [piece] };
  }
  if (existing.op === "and") return { op: "and", clauses: [...existing.clauses, piece] };
  return { op: "and", clauses: [existing, piece] };
}

function legacyJump(pages, page, question, rule) {
  const clause = legacyClause(question, rule);
  if (!clause || !rule.id) return null;
  const when = { op: "and", clauses: [clause] };
  if (rule.action === "end") {
    return { jump: { id: String(rule.id), when, target: { type: "end", id: "complete" } }, hides: [] };
  }
  if (rule.action === "goto_page") {
    return { jump: { id: String(rule.id), when, target: { type: "page", id: String(rule.targetId || "") } }, hides: [] };
  }
  if (rule.action !== "goto_question") return null;
  const found = findQuestion(pages, rule.targetId);
  const sourcePage = pages.findIndex((item) => item.id === page.id);
  const samePage = !found || found.pageIndex <= sourcePage;
  if (samePage) {
    return {
      jump: {
        id: String(rule.id),
        when,
        target: { type: "legacy", id: String(rule.targetId || rule.id) },
        legacyNote: "Skok do pytania na tej samej stronie nie jest już obsługiwany.",
      },
      hides: [],
    };
  }
  const negation = negateLegacy(question, rule);
  const jump = { id: String(rule.id), when, target: { type: "page", id: found.page.id } };
  if (!negation) {
    jump.legacyNote = "Tego warunku nie da się odwrócić, więc pytania przed celem pozostają widoczne.";
  }
  const hides = [];
  if (negation) {
    for (let index = 0; index < found.questionIndex; index += 1) {
      const piece = negation.op
        ? { ...negation, clauses: negation.clauses.map((entry) => ({ ...entry, id: `${entry.id}:${found.page.questions[index].id}` })) }
        : { ...negation, id: `${negation.id}:${found.page.questions[index].id}` };
      hides.push({ pageIndex: found.pageIndex, questionIndex: index, piece });
    }
  }
  return { jump, hides };
}

export function adaptSurvey(survey) {
  const pages = copyPages(survey);
  for (const page of pages) {
    if (!Array.isArray(page.jumps)) page.jumps = [];
    const jumpIds = new Set(page.jumps.map((jump) => jump?.id).filter(Boolean));
    const additions = [];
    for (const question of page.questions || []) {
      const legacy = (Array.isArray(question.logic) ? question.logic : []).filter(isLegacyRule);
      if (!legacy.length) continue;
      for (const rule of legacy) {
        if (jumpIds.has(rule.id)) continue;
        const built = legacyJump(pages, page, question, rule);
        if (!built) continue;
        additions.push(built.jump);
        jumpIds.add(built.jump.id);
        for (const hide of built.hides) {
          const target = pages[hide.pageIndex].questions[hide.questionIndex];
          target.displayCondition = andCondition(target.displayCondition, hide.piece);
        }
      }
      question.logic = [];
    }
    page.jumps = [...page.jumps, ...additions];
    if (!page.jumps.length) delete page.jumps;
  }
  return { pages };
}

function textValue(value) {
  return String(value ?? "").trim().toLowerCase();
}

function numberValue(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
}

function dateValue(value) {
  const text = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
}

function listValue(value) {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (value == null || value === "") return [];
  return [String(value)];
}

function selectedValues(question, value) {
  if (question.type === "multi") return Array.isArray(value) ? value.map((item) => String(item)) : [];
  if (value == null || value === "") return [];
  return [String(value)];
}

export function scoreChoices(question) {
  if (!question) return [];
  if (question.type === "nps") {
    return Array.from({ length: 11 }, (_, index) => ({ id: String(index), label: String(index) }));
  }
  if (question.type === "rating") {
    const max = Math.min(10, Math.max(3, Number(question.settings?.max) || 5));
    return Array.from({ length: max }, (_, index) => ({ id: String(index + 1), label: String(index + 1) }));
  }
  if (question.type === "single" || question.type === "dropdown" || question.type === "multi") {
    return (question.options || [])
      .filter((option) => option?.id)
      .map((option) => ({ id: String(option.id), label: option.label || "Opcja" }));
  }
  return [];
}

function compareOrdered(question, operator, value, expected) {
  const actual = question.type === "date" ? dateValue(value) : numberValue(value);
  if (actual == null) return false;
  if (operator === "between") {
    const bounds = Array.isArray(expected) ? expected : [];
    const min = question.type === "date" ? dateValue(bounds[0]) : numberValue(bounds[0]);
    const max = question.type === "date" ? dateValue(bounds[1]) : numberValue(bounds[1]);
    if (min == null || max == null || min > max) return false;
    return actual >= min && actual <= max;
  }
  const target = question.type === "date" ? dateValue(expected) : numberValue(expected);
  if (target == null) return false;
  if (operator === "eq") return actual === target;
  if (operator === "neq") return actual !== target;
  if (operator === "lt") return actual < target;
  if (operator === "lte") return actual <= target;
  if (operator === "gt") return actual > target;
  if (operator === "gte") return actual >= target;
  return false;
}

function evalOperator(question, operator, value, expected) {
  if (operator === "answered") return isFilled(question, value);
  if (operator === "not_answered") return !isFilled(question, value);
  if (operator === "in") {
    const expectedIds = listValue(expected);
    if (!expectedIds.length) return false;
    return selectedValues(question, value).some((id) => expectedIds.includes(id));
  }
  if (operator === "not_in") {
    const expectedIds = listValue(expected);
    return selectedValues(question, value).every((id) => !expectedIds.includes(id));
  }
  if (TEXT_TYPES.has(question.type)) {
    if (!isFilled(question, value)) return false;
    const actual = question.type === "probe" ? respondentUtterances(value).trim().toLowerCase() : textValue(value);
    if (operator === "eq") return actual === textValue(expected);
    if (operator === "neq") return actual !== textValue(expected);
    if (operator === "contains") {
      const needle = textValue(expected);
      return Boolean(needle) && actual.includes(needle);
    }
    return false;
  }
  if (NUMBER_TYPES.has(question.type) || question.type === "date") {
    return compareOrdered(question, operator, value, expected);
  }
  return false;
}

function variableFilled(value) {
  if (value == null) return false;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length > 0;
  return String(value).trim() !== "";
}

function evalVariable(id, operator, expected, variables) {
  if (!variables || !Object.prototype.hasOwnProperty.call(variables, id)) return false;
  const actual = variables[id];
  if (operator === "answered") return variableFilled(actual);
  if (operator === "not_answered") return !variableFilled(actual);
  if (operator === "in") {
    const expectedIds = listValue(expected);
    if (!expectedIds.length) return false;
    const selected = Array.isArray(actual) ? actual.map((item) => String(item)) : variableFilled(actual) ? [String(actual)] : [];
    return selected.some((item) => expectedIds.includes(item));
  }
  if (operator === "not_in") {
    const expectedIds = listValue(expected);
    const selected = Array.isArray(actual) ? actual.map((item) => String(item)) : variableFilled(actual) ? [String(actual)] : [];
    return selected.every((item) => !expectedIds.includes(item));
  }
  if (operator === "contains") {
    if (!variableFilled(actual)) return false;
    const needle = textValue(expected);
    return Boolean(needle) && textValue(actual).includes(needle);
  }
  const actualNumber = numberValue(actual);
  const expectedNumber = numberValue(expected);
  if (["eq", "neq", "lt", "lte", "gt", "gte", "between"].includes(operator) && actualNumber != null && (operator === "between" || expectedNumber != null || operator === "neq")) {
    return compareOrdered({ type: "number" }, operator, actualNumber, expected);
  }
  if (!variableFilled(actual)) return false;
  if (operator === "eq") return textValue(actual) === textValue(expected);
  if (operator === "neq") return textValue(actual) !== textValue(expected);
  return false;
}

export function attributeOperators() {
  return [
    { id: "eq", value: "text" },
    { id: "contains", value: "text" },
    { id: "answered", value: "none" },
    { id: "not_answered", value: "none" },
  ];
}

function attributeText(attributes, id) {
  if (!attributes || !Object.prototype.hasOwnProperty.call(attributes, id)) return "";
  return String(attributes[id] ?? "").trim();
}

function evalAttribute(id, operator, expected, attributes) {
  const actual = attributeText(attributes, id);
  if (operator === "answered") return actual !== "";
  if (operator === "not_answered") return actual === "";
  if (!actual) return false;
  if (operator === "eq") return textValue(actual) === textValue(expected);
  if (operator === "contains") {
    const needle = textValue(expected);
    return Boolean(needle) && textValue(actual).includes(needle);
  }
  return false;
}

function evalClause(clause, known, answers, variables, questionsById, attributes) {
  const source = clause?.source || {};
  if (source.type === "attribute") return evalAttribute(source.id, clause.operator, clause.value, attributes);
  if (source.type === "variable") return evalVariable(source.id, clause.operator, clause.value, variables);
  if (!questionsById.has(source.id)) return false;
  if (known.get(source.id) !== "visible") return clause.operator === "not_answered";
  return evalOperator(questionsById.get(source.id), clause.operator, answers?.[source.id], clause.value);
}

function evalNode(node, known, answers, variables, questionsById, attributes, depth) {
  if (node?.source) return evalClause(node, known, answers, variables, questionsById, attributes);
  if (!node?.op || !Array.isArray(node.clauses) || depth >= 1) return false;
  const results = node.clauses.map((clause) => (clause?.source ? evalClause(clause, known, answers, variables, questionsById, attributes) : false));
  return node.op === "or" ? results.some(Boolean) : results.every(Boolean);
}

function evalCondition(condition, known, answers, variables, questionsById, attributes) {
  if (!condition || !Array.isArray(condition.clauses)) return true;
  if (!condition.clauses.length) return true;
  const results = condition.clauses.map((clause) => evalNode(clause, known, answers, variables, questionsById, attributes, 0));
  return condition.op === "or" ? results.some(Boolean) : results.every(Boolean);
}

function jumpDestination(jump, pageIndexById) {
  const target = jump?.target || {};
  if (target.type === "legacy") return null;
  if (target.type === "end") return { type: "end", id: target.id === "screenout" ? "screenout" : "complete" };
  if (target.type === "page" && pageIndexById.has(target.id)) return { type: "page", id: target.id, index: pageIndexById.get(target.id) };
  return null;
}

function readVariableInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { params: {}, overrides: {}, attributes: {} };
  const hasEnvelope = Object.prototype.hasOwnProperty.call(input, "params") || Object.prototype.hasOwnProperty.call(input, "values") || Object.prototype.hasOwnProperty.call(input, "attributes");
  if (!hasEnvelope) return { params: input, overrides: input, attributes: {} };
  return {
    params: input.params && typeof input.params === "object" && !Array.isArray(input.params) ? input.params : {},
    overrides: input.values && typeof input.values === "object" && !Array.isArray(input.values) ? input.values : {},
    attributes: input.attributes && typeof input.attributes === "object" && !Array.isArray(input.attributes) ? input.attributes : {},
  };
}

function pretendOpen(page, fromIndex, known, answers) {
  const view = new Map(known);
  const usable = { ...(answers || {}) };
  const questions = page?.questions || [];
  for (let index = fromIndex; index < questions.length; index += 1) {
    const id = questions[index]?.id;
    if (!id || known.has(id)) continue;
    view.set(id, "visible");
    delete usable[id];
  }
  return { view, usable };
}

function activeVariables(survey, answers, known, input, questionsById, page, fromIndex) {
  const defined = survey?.variables;
  const read = readVariableInput(input);
  if (!Array.isArray(defined)) return { ...read.params };
  const values = {};
  for (const variable of defined) {
    if (!variable?.id || variable.type === "score" || variable.type === "assign") continue;
    const param = variable.param || variable.id;
    if (Object.prototype.hasOwnProperty.call(read.overrides, variable.id) && read.overrides[variable.id] !== "") {
      values[variable.id] = read.overrides[variable.id];
    } else if (Object.prototype.hasOwnProperty.call(read.params, param)) {
      values[variable.id] = read.params[param];
    } else if (Object.prototype.hasOwnProperty.call(read.overrides, variable.id)) {
      values[variable.id] = read.overrides[variable.id];
    } else {
      values[variable.id] = "";
    }
  }
  for (const variable of defined) {
    if (variable?.type !== "score" || !variable.id) continue;
    let total = 0;
    for (const point of variable.points || []) {
      if (known.get(point.questionId) !== "visible") continue;
      const question = questionsById.get(point.questionId);
      const selected = question ? selectedValues(question, answers?.[point.questionId]) : [];
      if (selected.includes(String(point.optionId))) total += Number(point.points) || 0;
    }
    values[variable.id] = total;
  }
  const pretend = pretendOpen(page, fromIndex, known, answers);
  for (const variable of defined) {
    if (variable?.type !== "assign" || !variable.id) continue;
    let matched = false;
    let chosen = "";
    for (const item of variable.cases || []) {
      if (!evalCondition(item.when, pretend.view, pretend.usable, values, questionsById, read.attributes)) continue;
      chosen = item.value ?? "";
      matched = true;
      break;
    }
    if (matched) values[variable.id] = chosen;
    else if (variable.fallback != null && variable.fallback !== "") values[variable.id] = variable.fallback;
    else values[variable.id] = "";
  }
  return values;
}

export function traceSurvey(survey, answers = {}, variables = {}) {
  const adapted = adaptSurvey(survey);
  const pages = adapted.pages;
  const questionsById = new Map();
  const pageIndexById = new Map();
  pages.forEach((page, index) => {
    pageIndexById.set(page.id, index);
    for (const question of page.questions || []) {
      if (question?.id) questionsById.set(question.id, question);
    }
  });

  const known = new Map();
  const pageStates = [];
  const path = [];
  const visited = new Set();
  let loop = false;
  let loopFrom = "";
  let end = { type: "end", id: "complete" };
  let cursor = 0;
  let guard = 0;
  let leftFrom = "";
  const attributes = readVariableInput(variables).attributes;
  let variableValues = activeVariables(survey, answers, known, variables, questionsById, null, 0);

  while (cursor >= 0 && cursor < pages.length && guard < pages.length + 8) {
    guard += 1;
    const page = pages[cursor];
    if (!page?.id || visited.has(page.id)) {
      loop = true;
      loopFrom = leftFrom;
      break;
    }
    visited.add(page.id);

    variableValues = activeVariables(survey, answers, known, variables, questionsById, page, 0);
    if (page.displayCondition && !evalCondition(page.displayCondition, known, answers, variableValues, questionsById, attributes)) {
      pageStates.push({ id: page.id, status: "skipped", reason: { code: "page_condition" } });
      for (const question of page.questions || []) known.set(question.id, "unreached");
      leftFrom = page.id;
      cursor += 1;
      continue;
    }

    const pageQuestions = page.questions || [];
    for (let questionIndex = 0; questionIndex < pageQuestions.length; questionIndex += 1) {
      const question = pageQuestions[questionIndex];
      variableValues = activeVariables(survey, answers, known, variables, questionsById, page, questionIndex);
      const show = !question.displayCondition || evalCondition(question.displayCondition, known, answers, variableValues, questionsById, attributes);
      known.set(question.id, show ? "visible" : "hidden");
    }

    const anyVisible = (page.questions || []).some((question) => known.get(question.id) === "visible");
    let taken = null;
    variableValues = activeVariables(survey, answers, known, variables, questionsById, page, pageQuestions.length);
    for (const jump of page.jumps || []) {
      const destination = jumpDestination(jump, pageIndexById);
      if (!destination) continue;
      if (jump.when && !evalCondition(jump.when, known, answers, variableValues, questionsById, attributes)) continue;
      taken = { jump, destination };
      break;
    }

    pageStates.push({
      id: page.id,
      status: anyVisible ? "shown" : "skipped",
      reason: taken
        ? { code: anyVisible ? "jump" : "empty", ruleId: taken.jump.id, target: taken.destination }
        : { code: anyVisible ? "next" : "empty" },
    });
    if (anyVisible) path.push({ pageId: page.id });

    leftFrom = page.id;
    if (!taken) {
      cursor += 1;
      continue;
    }
    if (taken.destination.type === "end") {
      end = { type: "end", id: taken.destination.id };
      break;
    }
    cursor = taken.destination.index;
  }

  if (guard >= pages.length + 8 && cursor < pages.length) {
    loop = true;
    loopFrom = leftFrom;
  }

  const seenPages = new Set(pageStates.map((page) => page.id));
  for (const page of pages) {
    if (seenPages.has(page.id)) continue;
    pageStates.push({ id: page.id, status: "jumped", reason: { code: "jumped" } });
    for (const question of page.questions || []) {
      if (!known.has(question.id)) known.set(question.id, "unreached");
    }
  }

  const questions = [];
  const visibleIds = [];
  const cleaned = {};
  for (const page of pages) {
    for (const question of page.questions || []) {
      if (!question?.id) continue;
      const status = known.get(question.id) || "unreached";
      questions.push({
        id: question.id,
        pageId: page.id,
        status,
        reason: { code: status === "visible" ? "visible" : status === "hidden" ? "hidden" : "unreached" },
      });
      if (status !== "visible" || isContentBlock(question.type)) continue;
      visibleIds.push(question.id);
      if (answers && Object.prototype.hasOwnProperty.call(answers, question.id)) cleaned[question.id] = answers[question.id];
    }
  }

  return { loop, loopFrom, end, path, pages: pageStates, questions, visibleIds, answers: cleaned, variables: variableValues };
}

export function surveyView(survey, answers, variables) {
  let current = answers && typeof answers === "object" ? { ...answers } : {};
  let trace = traceSurvey(survey, current, variables);
  const questions = new Map();
  for (const page of survey?.pages || []) {
    for (const question of page.questions || []) questions.set(question.id, question);
  }
  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false;
    for (const item of trace.questions) {
      if (item.status !== "visible") continue;
      const question = questions.get(item.id);
      if (question?.type !== "ranking" || current[question.id] != null) continue;
      current = { ...current, [question.id]: (question.options || []).map((option) => option.id) };
      changed = true;
    }
    if (!changed) break;
    trace = traceSurvey(survey, current, variables);
  }
  return { trace, answers: current };
}

export function sourceOperators(type) {
  if (["single", "dropdown", "multi"].includes(type)) {
    return [
      { id: "in", value: "options" },
      { id: "not_in", value: "options" },
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  if (NUMBER_TYPES.has(type)) {
    return [
      { id: "eq", value: "number" },
      { id: "neq", value: "number" },
      { id: "lt", value: "number" },
      { id: "lte", value: "number" },
      { id: "gt", value: "number" },
      { id: "gte", value: "number" },
      { id: "between", value: "between" },
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  if (TEXT_TYPES.has(type)) {
    return [
      { id: "eq", value: "text" },
      { id: "contains", value: "text" },
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  if (type === "date") {
    return [
      { id: "eq", value: "date" },
      { id: "lt", value: "date" },
      { id: "lte", value: "date" },
      { id: "gt", value: "date" },
      { id: "gte", value: "date" },
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  if (["branch", "matrix", "ranking", "maxdiff", "audio", "video", "file"].includes(type)) {
    return [
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  return [];
}
