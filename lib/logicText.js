import { translate } from "@/lib/locale";
import { isContentBlock } from "@/lib/labels";
import { formatAnswer } from "@/lib/logic";
import { labelTokens } from "@/lib/pipe";
import { questionsInOrder } from "@/lib/questionOrder";
import { attributeOperators, sourceOperators } from "@/lib/rules";
import { pageName } from "@/lib/shape";

export { questionsInOrder };

const OPERATORS = {
  in: "is one of",
  not_in: "is none of",
  answered: "has an answer",
  not_answered: "has no answer",
  eq: "equals",
  neq: "does not equal",
  lt: "is less than",
  lte: "is not greater than",
  gt: "is greater than",
  gte: "is not less than",
  between: "is between",
  contains: "contains",
};

export const OPERATOR_LABELS = Object.fromEntries(
  Object.entries(OPERATORS).map(([id, key]) => [id, key]),
);

function operatorLabel(locale, operator) {
  return translate(locale, OPERATORS[operator] || "matches condition");
}

function joinClauses(locale, op) {
  return translate(locale, op === "or" ? " or " : " and ");
}

export function questionLabel(entry, survey, locale = "en") {
  if (!entry) return translate(locale, "deleted question");
  const raw = String(entry.question.title || "").trim() || (entry.question.type === "text" ? translate(locale, "Paragraph") : translate(locale, "Question"));
  const title = survey ? labelTokens(raw, survey) : raw;
  const short = title.length > 48 ? `${title.slice(0, 47)}…` : title;
  return entry.number ? `Q${entry.number}. ${short}` : short;
}

export function pageLabel(survey, pageId, locale = "en") {
  const index = (survey?.pages || []).findIndex((page) => page.id === pageId);
  return index < 0 ? translate(locale, "deleted page") : pageName(index, locale);
}

export function endLabel(id, locale = "en") {
  return id === "screenout" ? translate(locale, "screen-out") : translate(locale, "thank you");
}

function optionLabel(question, id, locale) {
  return (question?.options || []).find((option) => option.id === id)?.label || translate(locale, "deleted option");
}

function valueText(question, operator, value, locale) {
  if (operator === "answered" || operator === "not_answered") return "";
  if (operator === "in" || operator === "not_in") {
    const ids = Array.isArray(value) ? value : [];
    if (!ids.length) return "…";
    return ids.map((id) => optionLabel(question, id, locale)).join(", ");
  }
  if (operator === "between") {
    const bounds = Array.isArray(value) ? value : [];
    return translate(locale, "{left} to {right}", { left: bounds[0] ?? "?", right: bounds[1] ?? "?" });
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

export function describeClause(clause, survey, variables = [], locale = "en") {
  if (!clause) return "";
  if (clause.op && Array.isArray(clause.clauses)) {
    const joiner = joinClauses(locale, clause.op);
    const parts = clause.clauses.map((item) => describeClause(item, survey, variables, locale)).filter(Boolean);
    return parts.length ? `(${parts.join(joiner)})` : "";
  }
  const source = clause.source || {};
  let name = translate(locale, "deleted question");
  let question = null;
  if (source.type === "variable") {
    name = variables.find((variable) => variable.id === source.id)?.name || translate(locale, "deleted variable");
  } else if (source.type === "attribute") {
    name = source.id ? translate(locale, "attribute {name}", { name: source.id }) : translate(locale, "deleted attribute");
  } else {
    const entry = questionsInOrder(survey).find((item) => item.question.id === source.id);
    question = entry?.question || null;
    name = questionLabel(entry, survey, locale);
  }
  const operator = operatorLabel(locale, clause.operator);
  const value = valueText(question, clause.operator, clause.value, locale);
  return value ? `${name} ${operator} ${value}` : `${name} ${operator}`;
}

export function describeCondition(condition, survey, variables = [], locale = "en") {
  if (!condition?.clauses?.length) return "";
  const joiner = joinClauses(locale, condition.op);
  return condition.clauses.map((clause) => describeClause(clause, survey, variables, locale)).filter(Boolean).join(joiner);
}

export function describeJump(jump, survey, variables = [], locale = "en") {
  const when = describeCondition(jump?.when, survey, variables, locale);
  let target = translate(locale, "unsupported target");
  if (jump?.target?.type === "end") target = endLabel(jump.target.id === "screenout" ? "screenout" : "complete", locale);
  if (jump?.target?.type === "page") target = pageLabel(survey, jump.target.id, locale);
  if (jump?.target?.type === "legacy") target = translate(locale, "unsupported jump");
  return when
    ? translate(locale, "After this page, go to {target} if {when}", { target, when })
    : translate(locale, "After this page, go to {target}", { target });
}

export function describeUsage(rule, survey, variables = [], locale = "en") {
  if (!rule) return "";
  if (rule.kind === "question") {
    const entry = questionsInOrder(survey).find((item) => item.question.id === rule.questionId);
    const when = describeCondition(rule.condition, survey, variables, locale);
    const question = questionLabel(entry, survey, locale);
    return when
      ? translate(locale, "Show {question} if {when}", { question, when })
      : translate(locale, "Show {question}", { question });
  }
  if (rule.kind === "jump") {
    return `${pageLabel(survey, rule.pageId, locale)}: ${describeJump(rule.jump, survey, variables, locale)}`;
  }
  if (rule.kind === "variable") {
    const variable = (variables || []).find((item) => item.id === rule.variableId);
    if (variable?.type === "score") {
      return translate(locale, "Variable {name} scores points from answers to this question.", { name: variable.name || translate(locale, "unnamed") });
    }
  }
  return rule.sentence || "";
}

function snapshotSource(source, survey, answers, variableValues, variables, locale) {
  if (source?.type === "attribute") return source.id ? translate(locale, "attribute {name}", { name: source.id }) : translate(locale, "deleted attribute");
  if (source?.type === "variable") {
    const name = variables.find((variable) => variable.id === source.id)?.name || translate(locale, "deleted variable");
    const value = variableValues?.[source.id];
    return value == null || value === ""
      ? translate(locale, "{name} has no value", { name })
      : translate(locale, "{name} = {value}", { name, value });
  }
  const entry = questionsInOrder(survey).find((item) => item.question.id === source?.id);
  const shown = entry ? formatAnswer(entry.question, answers?.[source?.id]) : "";
  const name = questionLabel(entry, survey, locale);
  return shown
    ? translate(locale, "{name} = {answer}", { name, answer: shown })
    : translate(locale, "{name} has no answer", { name });
}

function snapshotCondition(condition, survey, answers, variableValues, variables, locale, seen = new Set()) {
  const parts = [];
  for (const clause of condition?.clauses || []) {
    if (clause?.op) {
      const nested = snapshotCondition(clause, survey, answers, variableValues, variables, locale, seen);
      if (nested) parts.push(nested);
      continue;
    }
    const id = clause?.source?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    parts.push(snapshotSource(clause.source, survey, answers, variableValues, variables, locale));
  }
  const joiner = joinClauses(locale, condition?.op);
  return parts.join(joiner);
}

export function explainQuestion(survey, question, status, answers = {}, variables = [], variableValues = {}, locale = "en") {
  const sentence = question?.displayCondition ? describeCondition(question.displayCondition, survey, variables, locale) : "";
  if (status === "hidden") {
    const because = snapshotCondition(question?.displayCondition, survey, answers, variableValues, variables, locale);
    return sentence
      ? translate(locale, "Hidden because {because}. Condition: {sentence}", { because, sentence })
      : translate(locale, "Hidden");
  }
  if (status === "visible") {
    return sentence
      ? translate(locale, "Visible. Condition: {sentence}", { sentence })
      : translate(locale, "Visible");
  }
  return translate(locale, "Skipped by a jump");
}

export function explainPage(survey, state, answers = {}, variables = [], variableValues = {}, locale = "en") {
  const page = (survey?.pages || []).find((item) => item.id === state?.id);
  if (state?.reason?.code === "jumped" || state?.status === "jumped") return translate(locale, "Skipped by a jump");
  if (state?.reason?.code === "page_condition") {
    const sentence = describeCondition(page?.displayCondition, survey, variables, locale);
    const because = snapshotCondition(page?.displayCondition, survey, answers, variableValues, variables, locale);
    return translate(locale, "Skipped because {because}. Condition: {sentence}", { because, sentence });
  }
  const jump = (page?.jumps || []).find((item) => item.id === state?.reason?.ruleId);
  if (jump && state?.reason?.code === "jump") {
    const lead = state.status === "skipped"
      ? translate(locale, "Skipped because no visible question remained")
      : translate(locale, "Shown");
    return `${lead}. ${describeJump(jump, survey, variables, locale)}`;
  }
  if (state?.status === "skipped") return translate(locale, "Skipped because no visible question remained");
  if (state?.status === "shown") return translate(locale, "Shown. Next page follows unless a jump matches.");
  return translate(locale, "Skipped");
}