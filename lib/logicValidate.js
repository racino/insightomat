import { isContentBlock } from "@/lib/labels";
import { translate } from "@/lib/locale";
import { attributeOperators, describeCondition, describeJump, pageLabel, questionLabel, questionsInOrder, variableOperators } from "@/lib/logicText";
import { pipeIssues } from "@/lib/pipe";
import { adaptSurvey, scoreChoices, sourceOperators } from "@/lib/rules";

const CHOICE_TYPES = new Set(["single", "dropdown"]);

function walkClauses(condition, visit) {
  for (const clause of condition?.clauses || []) {
    if (clause?.source) visit(clause);
    else if (clause?.op) walkClauses(clause, visit);
  }
}

function hasDeepGroup(condition, depth = 0) {
  for (const clause of condition?.clauses || []) {
    if (!clause?.op) continue;
    if (depth >= 1) return true;
    if (hasDeepGroup(clause, depth + 1)) return true;
  }
  return false;
}

function clauseTruth(clause) {
  if (clause?.operator === "in" && Array.isArray(clause.value) && clause.value.length === 0) return "false";
  if (clause?.operator === "not_in" && Array.isArray(clause.value) && clause.value.length === 0) return "true";
  return "unknown";
}

function sameSource(left, right) {
  return left?.source?.type === right?.source?.type && left?.source?.id === right?.source?.id;
}

function disjointChoice(clauses, byId) {
  const groups = new Map();
  for (const clause of clauses) {
    if (clause?.operator !== "in" || clause.source?.type === "variable" || clause.source?.type === "attribute" || !Array.isArray(clause.value)) continue;
    const question = byId.get(clause.source?.id)?.question;
    if (!question || !CHOICE_TYPES.has(question.type)) continue;
    const key = clause.source.id;
    const list = groups.get(key) || [];
    list.push(new Set(clause.value));
    groups.set(key, list);
  }
  for (const sets of groups.values()) {
    for (let index = 0; index < sets.length; index += 1) {
      for (let other = index + 1; other < sets.length; other += 1) {
        const overlap = [...sets[index]].some((id) => sets[other].has(id));
        if (!overlap) return true;
      }
    }
  }
  return false;
}

function conditionTruth(condition, byId) {
  if (!condition?.clauses?.length) return "unknown";
  const op = condition.op === "or" ? "or" : "and";
  const parts = condition.clauses.map((clause) => (clause?.op ? conditionTruth(clause, byId) : clauseTruth(clause)));
  if (op === "or") {
    if (parts.includes("true")) return "true";
    if (parts.every((part) => part === "false")) return "false";
    return "unknown";
  }
  if (parts.includes("false")) return "false";
  const direct = condition.clauses.filter((clause) => clause?.source);
  const answeredAndEmpty = direct.some((clause, index) =>
    direct.slice(index + 1).some((other) => sameSource(clause, other) && ((clause.operator === "answered" && other.operator === "not_answered") || (clause.operator === "not_answered" && other.operator === "answered")))
  );
  if (answeredAndEmpty || disjointChoice(direct, byId)) return "false";
  if (parts.every((part) => part === "true")) return "true";
  return "unknown";
}

function stripCondition(condition, predicate) {
  if (!condition?.clauses) return null;
  const clauses = [];
  for (const clause of condition.clauses) {
    if (clause?.source) {
      if (!predicate(clause)) clauses.push(clause);
      continue;
    }
    if (clause?.op) {
      const nested = stripCondition(clause, predicate);
      if (nested) clauses.push(nested);
    }
  }
  if (!clauses.length) return null;
  return { ...condition, clauses };
}

function withoutEmpty(target, key, condition) {
  if (condition) target[key] = condition;
  else delete target[key];
}

export function stripMatching(pages, predicate) {
  const removedJumps = [];
  const next = (pages || []).map((page) => {
    const copy = { ...page, questions: (page.questions || []).map((question) => ({ ...question })) };
    withoutEmpty(copy, "displayCondition", stripCondition(page.displayCondition, predicate));
    const jumps = [];
    for (const jump of page.jumps || []) {
      const when = stripCondition(jump.when, predicate);
      if (jump.when?.clauses?.length && !when) {
        removedJumps.push(jump);
        continue;
      }
      jumps.push(when ? { ...jump, when } : { ...jump });
    }
    if (jumps.length) copy.jumps = jumps;
    else delete copy.jumps;
    copy.questions = copy.questions.map((question) => {
      const nextQuestion = { ...question };
      withoutEmpty(nextQuestion, "displayCondition", stripCondition(question.displayCondition, predicate));
      return nextQuestion;
    });
    return copy;
  });
  return { pages: next, removedJumps };
}

export function logicRules(survey, locale = "en") {
  const variables = survey?.variables || [];
  const rules = [];
  for (const page of survey?.pages || []) {
    if (page.displayCondition?.clauses?.length) {
      const pageTitle = pageLabel(survey, page.id, locale);
      const when = describeCondition(page.displayCondition, survey, variables, locale);
      rules.push({
        kind: "page",
        pageId: page.id,
        questionId: "",
        ruleId: `${page.id}:display`,
        condition: page.displayCondition,
        sentence: translate(locale, "Show {page} if {when}", { page: pageTitle, when }),
      });
    }
    for (const jump of page.jumps || []) {
      rules.push({
        kind: "jump",
        pageId: page.id,
        questionId: "",
        ruleId: jump.id || `${page.id}:jump`,
        condition: jump.when,
        jump,
        sentence: describeJump(jump, survey, variables, locale),
      });
    }
    for (const question of page.questions || []) {
      if (!question.displayCondition?.clauses?.length) continue;
      const when = describeCondition(question.displayCondition, survey, variables, locale);
      rules.push({
        kind: "question",
        pageId: page.id,
        questionId: question.id,
        ruleId: `${question.id}:display`,
        condition: question.displayCondition,
        sentence: translate(locale, "Show this question if {when}", { when }),
      });
    }
  }
  for (const variable of variables) {
    if (variable?.type === "score" && variable.points?.length) {
      rules.push({
        kind: "variable",
        pageId: "",
        questionId: "",
        variableId: variable.id,
        ruleId: `${variable.id}:score`,
        condition: {
          op: "or",
          clauses: variable.points.map((point) => ({ source: { type: "question", id: point.questionId }, operator: "in", value: [point.optionId] })),
        },
        sentence: translate(locale, "Variable {name} scores points from answers.", { name: variable.name }),
      });
    }
    if (variable?.type !== "assign") continue;
    for (const item of variable.cases || []) {
      rules.push({
        kind: "variable",
        pageId: "",
        questionId: "",
        variableId: variable.id,
        ruleId: item.id || `${variable.id}:case`,
        condition: item.when,
        sentence: `${variable.name}: ${describeCondition(item.when, survey, variables, locale)}`,
      });
    }
  }
  return rules;
}

export function stripVariableUses(variables, { questionId = "", optionId = "" } = {}) {
  return (variables || []).map((variable) => {
    if (variable?.type === "score") {
      const points = (variable.points || []).filter((point) => {
        if (questionId && point.questionId === questionId) return false;
        if (optionId && point.optionId === optionId) return false;
        return true;
      });
      return { ...variable, points };
    }
    if (variable?.type !== "assign") return variable;
    const predicate = (clause) => {
      if (questionId && clause.source?.type !== "variable" && clause.source?.id === questionId) return true;
      if (optionId && (clause.operator === "in" || clause.operator === "not_in") && Array.isArray(clause.value) && clause.value.includes(optionId)) return true;
      return false;
    };
    const cases = [];
    for (const item of variable.cases || []) {
      const when = stripCondition(item.when, predicate);
      if (item.when?.clauses?.length && !when) continue;
      cases.push(when ? { ...item, when } : { ...item });
    }
    return { ...variable, cases };
  });
}

function referencesQuestion(condition, questionId) {
  let hit = false;
  walkClauses(condition, (clause) => {
    if (clause.source?.type !== "variable" && clause.source?.id === questionId) hit = true;
  });
  return hit;
}

export function rulesAffectedByQuestion(survey, questionId) {
  return logicRules(survey).filter((rule) => {
    if (rule.kind === "question" && rule.questionId === questionId) return false;
    return referencesQuestion(rule.condition, questionId);
  });
}

export function rulesAffectedByOption(survey, optionId) {
  return logicRules(survey).filter((rule) => {
    let hit = false;
    walkClauses(rule.condition, (clause) => {
      if ((clause.operator === "in" || clause.operator === "not_in") && Array.isArray(clause.value) && clause.value.includes(optionId)) hit = true;
    });
    return hit;
  });
}

export function rulesAffectedByPage(survey, pageId) {
  const page = (survey?.pages || []).find((item) => item.id === pageId);
  const ids = new Set((page?.questions || []).map((question) => question.id));
  const seen = new Set();
  const rules = [];
  for (const rule of logicRules(survey)) {
    if (rule.pageId === pageId || seen.has(rule.ruleId)) continue;
    const references = [...ids].some((id) => referencesQuestion(rule.condition, id));
    const targets = rule.kind === "jump" && rule.jump?.target?.type === "page" && rule.jump.target.id === pageId;
    if (!references && !targets) continue;
    seen.add(rule.ruleId);
    rules.push(rule);
  }
  return rules;
}

export function usageByQuestion(survey) {
  const map = new Map();
  for (const rule of logicRules(survey)) {
    const seen = new Set();
    walkClauses(rule.condition, (clause) => {
      if (clause.source?.type === "variable" || clause.source?.type === "attribute") return;
      const id = clause.source?.id;
      if (!id || seen.has(id)) return;
      seen.add(id);
      const list = map.get(id) || [];
      list.push(rule);
      map.set(id, list);
    });
  }
  return map;
}

function issue(fields) {
  return {
    severity: fields.severity,
    code: fields.code,
    message: fields.message,
    pageId: fields.pageId || "",
    questionId: fields.questionId || "",
    ruleId: fields.ruleId || "",
  };
}

function withSentence(message, sentence) {
  return sentence ? `${message} ${sentence}` : message;
}

function hasEarlierQuestion(order, scope) {
  if (scope.kind === "variable") return order.some((entry) => entry.question?.id && !isContentBlock(entry.question.type));
  return order.some((entry) => {
    if (!entry.question?.id || isContentBlock(entry.question.type)) return false;
    if (scope.kind === "question") {
      return entry.pageIndex < scope.pageIndex || (entry.pageIndex === scope.pageIndex && entry.questionIndex < scope.questionIndex);
    }
    if (scope.kind === "page") return entry.pageIndex < scope.pageIndex;
    return entry.pageIndex <= scope.pageIndex;
  });
}

function sourceIsForward(entry, scope) {
  if (scope.kind === "variable") return false;
  if (scope.kind === "question") {
    return entry.pageIndex > scope.pageIndex || (entry.pageIndex === scope.pageIndex && entry.questionIndex >= scope.questionIndex);
  }
  if (scope.kind === "page") return entry.pageIndex >= scope.pageIndex;
  return entry.pageIndex > scope.pageIndex;
}

function allowedOperators(source, byId, variables) {
  if (source?.type === "attribute") return new Set(attributeOperators().map((item) => item.id));
  if (source?.type === "variable") {
    const variable = variables.find((item) => item.id === source.id);
    return new Set(variableOperators(variable).map((item) => item.id));
  }
  const question = byId.get(source?.id)?.question;
  return new Set(sourceOperators(question?.type).map((item) => item.id));
}

export function validateSurvey(input, locale = "en") {
  const survey = { ...(input || {}), pages: adaptSurvey(input || {}).pages };
  const pages = survey.pages || [];
  const variables = survey.variables || [];
  const variableIds = new Set(variables.filter((variable) => variable?.id).map((variable) => variable.id));
  const order = questionsInOrder(survey);
  const byId = new Map(order.map((entry) => [entry.question.id, entry]));
  const issues = [];

  function checkCondition(condition, scope) {
    if (!condition?.clauses?.length) return;
    const sentence = scope.sentence || "";
    if (hasDeepGroup(condition)) {
      issues.push(issue({ ...scope, severity: "error", code: "deep", message: withSentence(translate(locale, "The condition is nested more than one group deep."), sentence) }));
    }
    const leaves = [];
    walkClauses(condition, (clause) => leaves.push(clause));
    let missingVariables = 0;
    let otherSources = 0;
    for (const clause of leaves) {
      const source = clause.source || {};
      const ruleId = clause.id || scope.ruleId;
      if (source.type === "variable") {
        if (!variableIds.has(source.id)) {
          missingVariables += 1;
          continue;
        }
        otherSources += 1;
        const operators = allowedOperators(source, byId, variables);
        if (!operators.has(clause.operator)) {
          issues.push(issue({ ...scope, ruleId, severity: "error", code: "operator", message: withSentence(translate(locale, "The operator does not match the source type."), sentence) }));
        }
        continue;
      }
      if (source.type === "attribute") {
        otherSources += 1;
        const operators = allowedOperators(source, byId, variables);
        if (!source.id || !operators.has(clause.operator)) {
          issues.push(issue({ ...scope, ruleId, severity: "error", code: "operator", message: withSentence(translate(locale, "The operator does not match the contact attribute."), sentence) }));
        }
        continue;
      }
      otherSources += 1;
      const entry = byId.get(source.id);
      if (!entry) {
        issues.push(issue({ ...scope, ruleId, severity: "error", code: "missing", message: withSentence(translate(locale, "The rule refers to a deleted question."), sentence) }));
        continue;
      }
      if (sourceIsForward(entry, scope)) {
        issues.push(issue({ ...scope, ruleId, severity: "error", code: "forward", message: withSentence(translate(locale, "Source {label} comes after this rule.", { label: questionLabel(entry, survey, locale) }), sentence) }));
      }
      const operators = allowedOperators(source, byId, variables);
      if (!operators.has(clause.operator)) {
        issues.push(issue({ ...scope, ruleId, severity: "error", code: "operator", message: withSentence(translate(locale, "The operator does not match the source type."), sentence) }));
      }
      if ((clause.operator === "in" || clause.operator === "not_in") && Array.isArray(clause.value)) {
        const optionIds = new Set((entry.question.options || []).map((option) => option.id));
        if (clause.value.some((id) => !optionIds.has(id))) {
          issues.push(issue({ ...scope, ruleId, severity: "error", code: "missing", message: withSentence(translate(locale, "The rule refers to a deleted option."), sentence) }));
        }
      }
    }
    if (missingVariables && !otherSources && !hasEarlierQuestion(order, scope)) {
      issues.push(issue({ ...scope, severity: "warning", code: "missing_variable", message: withSentence(translate(locale, "The condition uses only a missing variable and no question comes before it."), sentence) }));
    } else if (missingVariables) {
      issues.push(issue({ ...scope, severity: "error", code: "missing", message: withSentence(translate(locale, "The rule refers to a deleted variable."), sentence) }));
    }
    const truth = conditionTruth(condition, byId);
    if (truth === "true" || truth === "false") {
      issues.push(issue({
        ...scope,
        severity: "warning",
        code: "constant",
        message: withSentence(truth === "true" ? translate(locale, "The condition is always true.") : translate(locale, "The condition is always false."), sentence),
      }));
    }
  }

  pages.forEach((page, pageIndex) => {
    if (page.displayCondition?.clauses?.length) {
      checkCondition(page.displayCondition, {
        pageId: page.id,
        pageIndex,
        kind: "page",
        ruleId: `${page.id}:display`,
        sentence: translate(locale, "Show {page} if {when}", { page: pageLabel(survey, page.id, locale), when: describeCondition(page.displayCondition, survey, variables, locale) }),
      });
    }
    (page.jumps || []).forEach((jump) => {
      const sentence = describeJump(jump, survey, variables, locale);
      const scope = { pageId: page.id, pageIndex, kind: "jump", ruleId: jump.id || `${page.id}:jump`, sentence };
      const target = jump.target || {};
      if (target.type === "legacy") {
        issues.push(issue({ ...scope, severity: "error", code: "legacy", message: withSentence(translate(locale, "A jump to a question on the same page is not supported. Remove or rewrite the rule."), sentence) }));
      } else if (target.type === "page") {
        const targetIndex = pages.findIndex((item) => item.id === target.id);
        if (targetIndex < 0) {
          issues.push(issue({ ...scope, severity: "error", code: "missing", message: withSentence(translate(locale, "The jump leads to a deleted page."), sentence) }));
        } else if (targetIndex <= pageIndex) {
          issues.push(issue({ ...scope, severity: "error", code: "backward", message: withSentence(translate(locale, "A jump can only go to a later page."), sentence) }));
        }
      } else if (target.type === "end") {
        if (target.id !== "complete" && target.id !== "screenout") {
          issues.push(issue({ ...scope, severity: "error", code: "missing", message: withSentence(translate(locale, "The jump has an unknown survey end."), sentence) }));
        }
      } else {
        issues.push(issue({ ...scope, severity: "error", code: "missing", message: withSentence(translate(locale, "The jump has an unknown target."), sentence) }));
      }
      checkCondition(jump.when, scope);
    });
    (page.questions || []).forEach((question, questionIndex) => {
      if (!question.displayCondition?.clauses?.length) return;
      checkCondition(question.displayCondition, {
        pageId: page.id,
        questionId: question.id,
        pageIndex,
        questionIndex,
        kind: "question",
        ruleId: `${question.id}:display`,
        sentence: translate(locale, "Show this question if {when}", { when: describeCondition(question.displayCondition, survey, variables, locale) }),
      });
    });
  });

  variables.forEach((variable, variableIndex) => {
    if (!variable?.id) return;
    if (variable.type === "score") {
      for (const point of variable.points || []) {
        const entry = byId.get(point.questionId);
        if (!entry) {
          issues.push(issue({ severity: "error", code: "missing", ruleId: variable.id, questionId: point.questionId, message: translate(locale, "Variable {name} refers to a deleted question.", { name: variable.name }) }));
          continue;
        }
        if (!scoreChoices(entry.question).some((option) => option.id === String(point.optionId))) {
          issues.push(issue({ severity: "error", code: "missing", pageId: entry.page.id, questionId: entry.question.id, ruleId: variable.id, message: translate(locale, "Variable {name} refers to a deleted option.", { name: variable.name }) }));
        }
      }
    }
    if (variable.type !== "assign") return;
    (variable.cases || []).forEach((item, index) => {
      const ruleId = item.id || `${variable.id}:${index}`;
      checkCondition(item.when, {
        kind: "variable",
        pageIndex: 0,
        questionIndex: 0,
        ruleId,
        sentence: `${variable.name}: ${describeCondition(item.when, survey, variables, locale)}`,
      });
      walkClauses(item.when, (clause) => {
        if (clause.source?.type !== "variable") return;
        const sourceIndex = variables.findIndex((candidate) => candidate.id === clause.source.id);
        if (sourceIndex >= variableIndex) {
          issues.push(issue({
            severity: "error",
            code: "forward",
            ruleId: clause.id || ruleId,
            message: withSentence(translate(locale, "Variable {name} reads a variable defined later or itself.", { name: variable.name }), `${variable.name}: ${describeCondition(item.when, survey, variables, locale)}`),
          }));
        }
      });
    });
  });

  for (const entry of order) {
    if (!entry.question.required || isContentBlock(entry.question.type)) continue;
    const hiddenByQuestion = entry.question.displayCondition && conditionTruth(entry.question.displayCondition, byId) === "false";
    const hiddenByPage = entry.page.displayCondition && conditionTruth(entry.page.displayCondition, byId) === "false";
    if (!hiddenByQuestion && !hiddenByPage) continue;
    issues.push(issue({
      severity: "info",
      code: "required_hidden",
      pageId: entry.page.id,
      questionId: entry.question.id,
      ruleId: `${entry.question.id}:display`,
      message: translate(locale, "{label} is required and hidden on every path.", { label: questionLabel(entry, survey, locale) }),
    }));
  }

  const targeted = new Set();
  for (const page of pages) {
    for (const jump of page.jumps || []) {
      if (conditionTruth(jump.when, byId) === "false") continue;
      if (jump.target?.type === "page") targeted.add(jump.target.id);
    }
  }
  pages.forEach((page, index) => {
    const own = page.displayCondition ? conditionTruth(page.displayCondition, byId) : "unknown";
    if (own === "false") {
      issues.push(issue({
        severity: "warning",
        code: "unreachable",
        pageId: page.id,
        ruleId: `${page.id}:display`,
        message: translate(locale, "{page} is unreachable because its condition is always false.", { page: pageLabel(survey, page.id, locale) }),
      }));
      return;
    }
    if (index === 0) return;
    const previous = pages[index - 1];
    const first = (previous.jumps || []).find((jump) => conditionTruth(jump.when, byId) !== "false");
    if (first && conditionTruth(first.when, byId) === "true" && !targeted.has(page.id)) {
      issues.push(issue({
        severity: "warning",
        code: "unreachable",
        pageId: page.id,
        ruleId: first.id || `${previous.id}:jump`,
        message: translate(locale, "{page} is unreachable because the previous page always jumps elsewhere.", { page: pageLabel(survey, page.id, locale) }),
      }));
    }
  });

  issues.push(...pipeIssues(survey, locale));

  const rank = { error: 0, warning: 1, info: 2 };
  return issues.sort((left, right) => rank[left.severity] - rank[right.severity]);
}

export function publishBlock(survey, locale = "en") {
  return validateSurvey(survey, locale).find((item) => item.severity === "error")?.message || "";
}
