import { isContentBlock } from "@/lib/labels";
import { formatAnswer } from "@/lib/logic";
import { labelTokens } from "@/lib/pipe";
import { questionsInOrder } from "@/lib/questionOrder";
import { attributeOperators, sourceOperators } from "@/lib/rules";
import { pageName } from "@/lib/shape";

export { questionsInOrder };

export const OPERATOR_LABELS = {
  in: "jest jedną z",
  not_in: "nie jest żadną z",
  answered: "ma odpowiedź",
  not_answered: "nie ma odpowiedzi",
  eq: "jest równe",
  neq: "jest inne niż",
  lt: "jest mniejsze niż",
  lte: "jest nie większe niż",
  gt: "jest większe niż",
  gte: "jest nie mniejsze niż",
  between: "jest pomiędzy",
  contains: "zawiera",
};

export function questionLabel(entry, survey) {
  if (!entry) return "usunięte pytanie";
  const raw = String(entry.question.title || "").trim() || (entry.question.type === "text" ? "Paragraf" : "Pytanie");
  const title = survey ? labelTokens(raw, survey) : raw;
  const short = title.length > 48 ? `${title.slice(0, 47)}…` : title;
  return entry.number ? `Q${entry.number}. ${short}` : short;
}

export function pageLabel(survey, pageId) {
  const index = (survey?.pages || []).findIndex((page) => page.id === pageId);
  return index < 0 ? "usunięta strona" : pageName(index);
}

export function endLabel(id) {
  return id === "screenout" ? "screen-out" : "podziękowanie";
}

function optionLabel(question, id) {
  return (question?.options || []).find((option) => option.id === id)?.label || "usunięta opcja";
}

function valueText(question, operator, value) {
  if (operator === "answered" || operator === "not_answered") return "";
  if (operator === "in" || operator === "not_in") {
    const ids = Array.isArray(value) ? value : [];
    if (!ids.length) return "…";
    return ids.map((id) => optionLabel(question, id)).join(", ");
  }
  if (operator === "between") {
    const bounds = Array.isArray(value) ? value : [];
    return `${bounds[0] ?? "?"} a ${bounds[1] ?? "?"}`;
  }
  if (value == null || value === "") return "…";
  return String(value);
}

export function variableOperators(variable) {
  return sourceOperators(variable?.type === "score" ? "number" : "short_text");
}

export { attributeOperators };

export function availableSources(survey, { pageId, questionId, includePage = false, includeAll = false, variables = [], attributeKeys = [] } = {}) {
  const list = questionsInOrder(survey);
  const current = questionId ? list.find((item) => item.question.id === questionId) : null;
  const pageIndex = (survey?.pages || []).findIndex((page) => page.id === pageId);
  const questions = list.filter((item) => {
    if (!item.question?.id || isContentBlock(item.question.type)) return false;
    if (!sourceOperators(item.question.type).length) return false;
    if (questionId && item.question.id === questionId) return false;
    if (includeAll) return true;
    if (includePage) return pageIndex < 0 || item.pageIndex <= pageIndex;
    if (current) {
      return item.pageIndex < current.pageIndex || (item.pageIndex === current.pageIndex && item.questionIndex < current.questionIndex);
    }
    return pageIndex < 0 ? false : item.pageIndex < pageIndex;
  });
  return {
    questions,
    variables: (variables || []).filter((variable) => variable?.id && variable?.name),
    attributes: [...new Set((attributeKeys || []).map((key) => String(key || "").trim()).filter(Boolean))].map((key) => ({ id: key, name: key })),
  };
}

export function describeClause(clause, survey, variables = []) {
  if (!clause) return "";
  if (clause.op && Array.isArray(clause.clauses)) {
    const joiner = clause.op === "or" ? " lub " : " oraz ";
    const parts = clause.clauses.map((item) => describeClause(item, survey, variables)).filter(Boolean);
    return parts.length ? `(${parts.join(joiner)})` : "";
  }
  const source = clause.source || {};
  let name = "usunięte pytanie";
  let question = null;
  if (source.type === "variable") {
    name = variables.find((variable) => variable.id === source.id)?.name || "usunięta zmienna";
  } else if (source.type === "attribute") {
    name = source.id ? `atrybut ${source.id}` : "usunięty atrybut";
  } else {
    const entry = questionsInOrder(survey).find((item) => item.question.id === source.id);
    question = entry?.question || null;
    name = questionLabel(entry, survey);
  }
  const operator = OPERATOR_LABELS[clause.operator] || "spełnia warunek";
  const value = valueText(question, clause.operator, clause.value);
  return value ? `${name} ${operator} ${value}` : `${name} ${operator}`;
}

export function describeCondition(condition, survey, variables = []) {
  if (!condition?.clauses?.length) return "";
  const joiner = condition.op === "or" ? " lub " : " oraz ";
  return condition.clauses.map((clause) => describeClause(clause, survey, variables)).filter(Boolean).join(joiner);
}

export function describeJump(jump, survey, variables = []) {
  const when = describeCondition(jump?.when, survey, variables);
  let target = "nieobsługiwany cel";
  if (jump?.target?.type === "end") target = jump.target.id === "screenout" ? "screen-outu" : "podziękowania";
  if (jump?.target?.type === "page") target = pageLabel(survey, jump.target.id);
  if (jump?.target?.type === "legacy") target = "nieobsługiwany skok";
  return when ? `Po tej stronie przejdź do ${target}, jeśli ${when}` : `Po tej stronie przejdź do ${target}`;
}

export function describeUsage(rule, survey, variables = []) {
  if (!rule) return "";
  if (rule.kind === "question") {
    const entry = questionsInOrder(survey).find((item) => item.question.id === rule.questionId);
    const when = describeCondition(rule.condition, survey, variables);
    return when ? `Pokaż ${questionLabel(entry, survey)}, jeśli ${when}` : `Pokaż ${questionLabel(entry, survey)}`;
  }
  if (rule.kind === "jump") {
    return `${pageLabel(survey, rule.pageId)}: ${describeJump(rule.jump, survey, variables)}`;
  }
  if (rule.kind === "variable") {
    const variable = (variables || []).find((item) => item.id === rule.variableId);
    if (variable?.type === "score") return `Zmienna ${variable.name || "bez nazwy"} liczy punkty z odpowiedzi na to pytanie.`;
  }
  return rule.sentence || "";
}

function snapshotSource(source, survey, answers, variableValues, variables) {
  if (source?.type === "attribute") return source.id ? `atrybut ${source.id}` : "usunięty atrybut";
  if (source?.type === "variable") {
    const name = variables.find((variable) => variable.id === source.id)?.name || "usunięta zmienna";
    const value = variableValues?.[source.id];
    return value == null || value === "" ? `${name} bez wartości` : `${name} = ${value}`;
  }
  const entry = questionsInOrder(survey).find((item) => item.question.id === source?.id);
  const shown = entry ? formatAnswer(entry.question, answers?.[source?.id]) : "";
  const name = questionLabel(entry, survey);
  return shown ? `${name} = ${shown}` : `${name} bez odpowiedzi`;
}

function snapshotCondition(condition, survey, answers, variableValues, variables, seen = new Set()) {
  const parts = [];
  for (const clause of condition?.clauses || []) {
    if (clause?.op) {
      const nested = snapshotCondition(clause, survey, answers, variableValues, variables, seen);
      if (nested) parts.push(nested);
      continue;
    }
    const id = clause?.source?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    parts.push(snapshotSource(clause.source, survey, answers, variableValues, variables));
  }
  const joiner = condition?.op === "or" ? " lub " : " oraz ";
  return parts.join(joiner);
}

export function explainQuestion(survey, question, status, answers = {}, variables = [], variableValues = {}) {
  const sentence = question?.displayCondition ? describeCondition(question.displayCondition, survey, variables) : "";
  if (status === "hidden") {
    const because = snapshotCondition(question?.displayCondition, survey, answers, variableValues, variables);
    return sentence ? `Ukryte, bo ${because}. Warunek: ${sentence}` : "Ukryte";
  }
  if (status === "visible") return sentence ? `Widoczne. Warunek: ${sentence}` : "Widoczne";
  return "Pominięte przez skok";
}

export function explainPage(survey, state, answers = {}, variables = [], variableValues = {}) {
  const page = (survey?.pages || []).find((item) => item.id === state?.id);
  if (state?.reason?.code === "jumped" || state?.status === "jumped") return "Pominięta przez skok";
  if (state?.reason?.code === "page_condition") {
    const sentence = describeCondition(page?.displayCondition, survey, variables);
    const because = snapshotCondition(page?.displayCondition, survey, answers, variableValues, variables);
    return `Pominięta, bo ${because}. Warunek: ${sentence}`;
  }
  const jump = (page?.jumps || []).find((item) => item.id === state?.reason?.ruleId);
  if (jump && state?.reason?.code === "jump") {
    const lead = state.status === "skipped" ? "Pominięta, bo nie zostało żadne widoczne pytanie" : "Pokazana";
    return `${lead}. ${describeJump(jump, survey, variables)}`;
  }
  if (state?.status === "skipped") return "Pominięta, bo nie zostało żadne widoczne pytanie";
  if (state?.status === "shown") return "Pokazana. Dalej idzie następna strona, jeśli żaden skok nie pasuje.";
  return "Pominięta";
}
