"use client";

import { useMemo, useState } from "react";
import { ConditionEditor } from "@/components/RuleSentence";
import { useT } from "@/components/locale";
import { Button } from "@/components/ui";
import { questionsInOrder } from "@/lib/logicText";
import { labelTokens } from "@/lib/pipe";
import { logicRules, validateSurvey } from "@/lib/logicValidate";
import { scoreChoices } from "@/lib/rules";
import { fieldClass } from "@/lib/styles";

function clauseIds(condition, ids = []) {
  for (const clause of condition?.clauses || []) {
    if (clause?.id) ids.push(clause.id);
    if (clause?.op) clauseIds(clause, ids);
  }
  return ids;
}

function ruleStatus(rule, issues, t) {
  const ids = new Set([rule.ruleId, ...clauseIds(rule.condition)]);
  const related = issues.filter((item) => ids.has(item.ruleId));
  if (related.some((item) => item.severity === "error")) return t("Error");
  if (related.some((item) => item.severity === "warning")) return t("Warning");
  if (related.some((item) => item.severity === "info")) return t("Information");
  return t("OK");
}

function targetLabel(rule, survey, t) {
  if (rule.kind === "question") {
    const entry = questionsInOrder(survey).find((item) => item.question.id === rule.questionId);
    return entry ? `${t("Question")} ${entry.number || ""}`.trim() : t("Question");
  }
  if (rule.kind === "page") return t("Page");
  if (rule.kind === "jump") return t("Jump");
  return t("Variable");
}

const GROUPS = [
  { type: "hidden", titleKey: "Hidden fields" },
  { type: "score", titleKey: "Score" },
  { type: "assign", titleKey: "Assignment" },
];

function variableType(variable) {
  return variable?.type === "score" || variable?.type === "assign" ? variable.type : "hidden";
}

export function LogicOverview({ survey, variables = [], attributeKeys = [], disabled = false, onChange, onOpen, onBack }) {
  const { t, locale } = useT();
  const [filter, setFilter] = useState("");
  const issues = useMemo(() => validateSurvey({ ...survey, variables }, locale), [survey, variables, locale]);
  const rules = useMemo(() => logicRules({ ...survey, variables }, locale), [survey, variables, locale]);
  const questions = questionsInOrder(survey).filter((entry) => entry.number);
  const sources = questionsInOrder(survey).filter((entry) => scoreChoices(entry.question).length);
  const visibleRules = rules.filter((rule) => {
    if (!filter) return true;
    if (rule.questionId === filter) return true;
    return clauseIds(rule.condition).length >= 0 && JSON.stringify(rule.condition || {}).includes(`"id":"${filter}"`);
  });

  function update(id, patch) {
    onChange(variables.map((variable) => (variable.id === id ? { ...variable, ...patch } : variable)));
  }

  function add(type) {
    const id = crypto.randomUUID();
    if (type === "hidden") onChange([...variables, { id, type, name: t("Parameter"), param: "src" }]);
    if (type === "score") {
      const source = sources[0];
      const choice = source ? scoreChoices(source.question)[0] : null;
      const points = source && choice ? [{ questionId: source.question.id, optionId: choice.id, points: 1 }] : [];
      onChange([...variables, { id, type, name: t("Points"), points }]);
    }
    if (type === "assign") onChange([...variables, { id, type, name: t("Assignment"), cases: [] }]);
  }

  function renderVariable(variable, index) {
    return (
          <div key={variable.id} className="space-y-3 rounded-xl bg-paper p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="block min-w-40 flex-1 text-sm">
                <span className="mb-1.5 block font-medium">{t("Variable name")}</span>
                <input className={fieldClass} disabled={disabled} value={variable.name || ""} maxLength={80} onChange={(event) => update(variable.id, { name: event.target.value })} />
              </label>
              {variableType(variable) === "hidden" ? (
                <label className="block min-w-32 text-sm">
                  <span className="mb-1.5 block font-medium">{t("URL parameter")}</span>
                  <input className={fieldClass} disabled={disabled} value={variable.param || ""} maxLength={64} onChange={(event) => update(variable.id, { param: event.target.value })} />
                </label>
              ) : null}
              {disabled ? null : (
                <Button variant="danger" icon="trash" onClick={() => onChange(variables.filter((item) => item.id !== variable.id))}>
                  {t("Delete")}
                </Button>
              )}
            </div>
            {variableType(variable) === "score" ? (
              <div className="space-y-2">
                {sources.length ? null : (
                  <p className="text-sm text-muted">{t("Score adds points from choice, rating, and NPS questions. This survey has none.")}</p>
                )}
                {(variable.points || []).map((point, pointIndex) => {
                  const known = sources.some((entry) => entry.question.id === point.questionId);
                  const listed = known
                    ? sources
                    : [...sources, questionsInOrder(survey).find((entry) => entry.question.id === point.questionId)].filter(Boolean);
                  const question = listed.find((entry) => entry.question.id === point.questionId)?.question;
                  const answers = scoreChoices(question);
                  const answerOptions = answers.some((option) => option.id === String(point.optionId)) || point.optionId == null || point.optionId === ""
                    ? answers
                    : [...answers, { id: String(point.optionId), label: t("Removed answer") }];
                  return (
                    <div key={`${point.questionId}:${point.optionId}:${pointIndex}`} className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_6rem_auto] sm:items-end">
                      <label className="block min-w-0 text-sm">
                        <span className="mb-1.5 block font-medium">{t("Question")}</span>
                        <select
                          className={fieldClass}
                          disabled={disabled}
                          value={point.questionId}
                          onChange={(event) => {
                            const nextQuestion = sources.find((entry) => entry.question.id === event.target.value)?.question;
                            const points = [...variable.points];
                            points[pointIndex] = { questionId: event.target.value, optionId: scoreChoices(nextQuestion)[0]?.id || "", points: point.points };
                            update(variable.id, { points });
                          }}
                        >
                          {listed.map((entry) => (
                            <option key={entry.question.id} value={entry.question.id}>
                              {entry.number ? `Q${entry.number}. ` : ""}{labelTokens(entry.question.title, survey) || t("Question")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block min-w-0 text-sm">
                        <span className="mb-1.5 block font-medium">{t("Answer")}</span>
                        <select
                          className={fieldClass}
                          disabled={disabled}
                          value={point.optionId}
                          onChange={(event) => {
                            const points = [...variable.points];
                            points[pointIndex] = { ...point, optionId: event.target.value };
                            update(variable.id, { points });
                          }}
                        >
                          {answerOptions.map((option) => (
                            <option key={option.id} value={option.id}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1.5 block font-medium">{t("Points")}</span>
                        <input
                          className={fieldClass}
                          type="number"
                          disabled={disabled}
                          value={point.points}
                          onChange={(event) => {
                            const points = [...variable.points];
                            points[pointIndex] = { ...point, points: event.target.value };
                            update(variable.id, { points });
                          }}
                        />
                      </label>
                      {disabled ? null : (
                        <Button variant="danger" icon="trash" onClick={() => update(variable.id, { points: variable.points.filter((_, itemIndex) => itemIndex !== pointIndex) })}>
                          {t("Delete")}
                        </Button>
                      )}
                    </div>
                  );
                })}
                {disabled || !sources.length ? null : (
                  <Button
                    variant="secondary"
                    icon="plus"
                    onClick={() => update(variable.id, { points: [...(variable.points || []), { questionId: sources[0].question.id, optionId: scoreChoices(sources[0].question)[0]?.id || "", points: 1 }] })}
                  >
                    {t("Add points")}
                  </Button>
                )}
              </div>
            ) : null}
            {variableType(variable) === "assign" ? (
              <div className="space-y-3">
                {(variable.cases || []).map((item, caseIndex) => (
                  <div key={item.id || caseIndex} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="block text-sm">
                        <span className="mb-1.5 block font-medium">{t("Value")}</span>
                        <input
                          className={fieldClass}
                          disabled={disabled}
                          value={item.value || ""}
                          maxLength={200}
                          onChange={(event) => {
                            const cases = [...variable.cases];
                            cases[caseIndex] = { ...item, value: event.target.value };
                            update(variable.id, { cases });
                          }}
                        />
                      </label>
                      {disabled ? null : (
                        <Button
                          variant="danger"
                          icon="trash"
                          onClick={() => update(variable.id, { cases: variable.cases.filter((_, itemIndex) => itemIndex !== caseIndex) })}
                        >
                          {t("Delete")}
                        </Button>
                      )}
                    </div>
                    <ConditionEditor
                      buttonLabel={t("Add condition")}
                      sentenceLead={t("if")}
                      includeAll
                      condition={item.when}
                      survey={survey}
                      variables={variables.slice(0, index)}
                      attributeKeys={attributeKeys}
                      disabled={disabled}
                      onChange={(when) => {
                        if (!when?.clauses?.length) {
                          update(variable.id, { cases: variable.cases.filter((_, itemIndex) => itemIndex !== caseIndex) });
                          return;
                        }
                        const cases = [...variable.cases];
                        cases[caseIndex] = { ...item, when };
                        update(variable.id, { cases });
                      }}
                    />
                  </div>
                ))}
                {disabled ? null : (
                  <Button
                    variant="secondary"
                    icon="plus"
                    onClick={() => {
                      const earlier = variables.slice(0, index);
                      const source = sources[0]
                        ? { type: "question", id: sources[0].question.id }
                        : earlier[0]
                          ? { type: "variable", id: earlier[0].id }
                          : questions[0]
                            ? { type: "question", id: questions[0].question.id }
                            : null;
                      if (!source) return;
                      const when = { op: "and", clauses: [{ id: crypto.randomUUID(), source, operator: "answered", value: "" }] };
                      update(variable.id, { cases: [...(variable.cases || []), { id: crypto.randomUUID(), when, value: "" }] });
                    }}
                  >
                    {t("Add rule")}
                  </Button>
                )}
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">{t("Otherwise")}</span>
                  <input className={fieldClass} disabled={disabled} value={variable.fallback || ""} maxLength={200} placeholder={t("Empty")} onChange={(event) => update(variable.id, { fallback: event.target.value })} />
                </label>
              </div>
            ) : null}
          </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" icon="arrow-left" onClick={onBack}>{t("Back to editing")}</Button>
        {disabled ? null : (
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button variant="secondary" icon="plus" onClick={() => add("hidden")}>{t("Hidden field")}</Button>
            <Button variant="secondary" icon="plus" onClick={() => add("score")}>{t("Score")}</Button>
            <Button variant="secondary" icon="plus" onClick={() => add("assign")}>{t("Assignment")}</Button>
          </div>
        )}
      </div>
      {variables.length ? null : <p className="text-sm text-muted">{t("No variables yet. A hidden field reads a URL parameter. Score sums answer points. Assignment sets a fixed value.")}</p>}
      {GROUPS.map((group) => {
        const items = variables
          .map((variable, index) => ({ variable, index }))
          .filter(({ variable }) => variableType(variable) === group.type);
        if (!items.length) return null;
        return (
          <section key={group.type} className="space-y-4 rounded-2xl border border-line bg-card p-5">
            <h2 className="text-sm font-medium">{t(group.titleKey)}</h2>
            {items.map(({ variable, index }) => renderVariable(variable, index))}
          </section>
        );
      })}

      <section className="rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">{t("Rules")}</h2>
          <label className="block text-sm">
            <span className="sr-only">{t("Filter by question")}</span>
            <select className={fieldClass} value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="">{t("All questions")}</option>
              {questions.map((entry) => (
                <option key={entry.question.id} value={entry.question.id}>
                  Q{entry.number}. {labelTokens(entry.question.title, survey) || t("Question")}
                </option>
              ))}
            </select>
          </label>
        </div>
        {visibleRules.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t("Target")}</th>
                  <th className="py-2 pr-3 font-medium">{t("Sentence")}</th>
                  <th className="py-2 font-medium">{t("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleRules.map((rule) => (
                  <tr key={rule.ruleId} className="border-t border-line align-top">
                    <td className="py-2 pr-3">{targetLabel(rule, survey, t)}</td>
                    <td className="py-2 pr-3">
                      {rule.kind === "variable" ? (
                        rule.sentence
                      ) : (
                        <button type="button" className="text-left hover:underline" onClick={() => onOpen(rule)}>
                          {rule.sentence}
                        </button>
                      )}
                    </td>
                    <td className="py-2">{ruleStatus(rule, issues, t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">{t("No rules yet.")}</p>
        )}
      </section>
    </div>
  );
}
