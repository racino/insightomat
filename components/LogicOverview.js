"use client";

import { useMemo, useState } from "react";
import { ConditionEditor } from "@/components/RuleSentence";
import { Button } from "@/components/ui";
import { questionsInOrder } from "@/lib/logicText";
import { labelTokens } from "@/lib/pipe";
import { logicRules, validateSurvey } from "@/lib/logicValidate";
import { fieldClass } from "@/lib/styles";

const CHOICES = new Set(["single", "dropdown", "multi"]);

function clauseIds(condition, ids = []) {
  for (const clause of condition?.clauses || []) {
    if (clause?.id) ids.push(clause.id);
    if (clause?.op) clauseIds(clause, ids);
  }
  return ids;
}

function ruleStatus(rule, issues) {
  const ids = new Set([rule.ruleId, ...clauseIds(rule.condition)]);
  const related = issues.filter((item) => ids.has(item.ruleId));
  if (related.some((item) => item.severity === "error")) return "Błąd";
  if (related.some((item) => item.severity === "warning")) return "Uwaga";
  if (related.some((item) => item.severity === "info")) return "Informacja";
  return "OK";
}

function targetLabel(rule, survey) {
  if (rule.kind === "question") {
    const entry = questionsInOrder(survey).find((item) => item.question.id === rule.questionId);
    return entry ? `Pytanie ${entry.number || ""}`.trim() : "Pytanie";
  }
  if (rule.kind === "page") return "Strona";
  if (rule.kind === "jump") return "Skok";
  return "Zmienna";
}

export function LogicOverview({ survey, variables = [], disabled = false, onChange, onOpen }) {
  const [filter, setFilter] = useState("");
  const issues = useMemo(() => validateSurvey({ ...survey, variables }), [survey, variables]);
  const rules = useMemo(() => logicRules({ ...survey, variables }), [survey, variables]);
  const questions = questionsInOrder(survey).filter((entry) => entry.number);
  const choices = questionsInOrder(survey).filter((entry) => CHOICES.has(entry.question.type));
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
    if (type === "hidden") onChange([...variables, { id, type, name: "Parametr", param: "src" }]);
    if (type === "score") onChange([...variables, { id, type, name: "Punkty", points: [] }]);
    if (type === "assign") onChange([...variables, { id, type, name: "Przypisanie", cases: [] }]);
  }

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Zmienne</h2>
          {disabled ? null : (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon="plus" onClick={() => add("hidden")}>Pole ukryte</Button>
              <Button variant="secondary" icon="plus" onClick={() => add("score")}>Score</Button>
              <Button variant="secondary" icon="plus" onClick={() => add("assign")}>Przypisanie</Button>
            </div>
          )}
        </div>
        {variables.length ? null : <p className="text-sm text-muted">Brak zmiennych. Pole ukryte czyta parametr adresu. Score sumuje punkty odpowiedzi. Przypisanie ustawia stałą wartość.</p>}
        {variables.map((variable, index) => (
          <div key={variable.id} className="space-y-3 rounded-xl bg-paper p-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="block min-w-40 flex-1 text-sm">
                <span className="mb-1.5 block font-medium">Nazwa</span>
                <input className={fieldClass} disabled={disabled} value={variable.name || ""} maxLength={80} onChange={(event) => update(variable.id, { name: event.target.value })} />
              </label>
              {variable.type === "hidden" ? (
                <label className="block min-w-32 text-sm">
                  <span className="mb-1.5 block font-medium">Parametr adresu</span>
                  <input className={fieldClass} disabled={disabled} value={variable.param || ""} maxLength={64} onChange={(event) => update(variable.id, { param: event.target.value })} />
                </label>
              ) : (
                <p className="pb-2 text-sm text-muted">{variable.type === "score" ? "Score" : "Przypisanie"}</p>
              )}
              {disabled ? null : (
                <Button variant="danger" icon="trash" onClick={() => onChange(variables.filter((item) => item.id !== variable.id))}>
                  Usuń
                </Button>
              )}
            </div>
            {variable.type === "score" ? (
              <div className="space-y-2">
                {(variable.points || []).map((point, pointIndex) => {
                  const question = choices.find((entry) => entry.question.id === point.questionId)?.question;
                  return (
                    <div key={`${point.questionId}:${point.optionId}:${pointIndex}`} className="flex flex-wrap items-center gap-2">
                      <select
                        className={fieldClass}
                        disabled={disabled}
                        value={point.questionId}
                        onChange={(event) => {
                          const nextQuestion = choices.find((entry) => entry.question.id === event.target.value)?.question;
                          const points = [...variable.points];
                          points[pointIndex] = { questionId: event.target.value, optionId: nextQuestion?.options?.[0]?.id || "", points: point.points };
                          update(variable.id, { points });
                        }}
                      >
                        {choices.map((entry) => (
                          <option key={entry.question.id} value={entry.question.id}>
                            {entry.number ? `Q${entry.number}. ` : ""}{labelTokens(entry.question.title, survey) || "Pytanie"}
                          </option>
                        ))}
                      </select>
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
                        {(question?.options || []).map((option) => (
                          <option key={option.id} value={option.id}>{option.label}</option>
                        ))}
                      </select>
                      <input
                        className={`${fieldClass} w-24`}
                        type="number"
                        disabled={disabled}
                        value={point.points}
                        onChange={(event) => {
                          const points = [...variable.points];
                          points[pointIndex] = { ...point, points: event.target.value };
                          update(variable.id, { points });
                        }}
                      />
                      {disabled ? null : (
                        <Button variant="danger" icon="trash" onClick={() => update(variable.id, { points: variable.points.filter((_, itemIndex) => itemIndex !== pointIndex) })}>
                          Usuń
                        </Button>
                      )}
                    </div>
                  );
                })}
                {disabled || !choices.length ? null : (
                  <Button
                    variant="secondary"
                    icon="plus"
                    onClick={() => update(variable.id, { points: [...(variable.points || []), { questionId: choices[0].question.id, optionId: choices[0].question.options?.[0]?.id || "", points: 1 }] })}
                  >
                    Dodaj punkty
                  </Button>
                )}
              </div>
            ) : null}
            {variable.type === "assign" ? (
              <div className="space-y-3">
                {(variable.cases || []).map((item, caseIndex) => (
                  <div key={item.id || caseIndex} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="block text-sm">
                        <span className="mb-1.5 block font-medium">Wartość</span>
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
                          Usuń
                        </Button>
                      )}
                    </div>
                    <ConditionEditor
                      buttonLabel="Dodaj warunek"
                      sentenceLead="jeśli"
                      includeAll
                      condition={item.when}
                      survey={survey}
                      variables={variables.slice(0, index)}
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
                      const source = choices[0]
                        ? { type: "question", id: choices[0].question.id }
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
                    Dodaj regułę
                  </Button>
                )}
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">W przeciwnym razie</span>
                  <input className={fieldClass} disabled={disabled} value={variable.fallback || ""} maxLength={200} placeholder="Puste" onChange={(event) => update(variable.id, { fallback: event.target.value })} />
                </label>
              </div>
            ) : null}
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Reguły</h2>
          <label className="block text-sm">
            <span className="sr-only">Filtruj po pytaniu</span>
            <select className={fieldClass} value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="">Wszystkie pytania</option>
              {questions.map((entry) => (
                <option key={entry.question.id} value={entry.question.id}>
                  Q{entry.number}. {labelTokens(entry.question.title, survey) || "Pytanie"}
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
                  <th className="py-2 pr-3 font-medium">Cel</th>
                  <th className="py-2 pr-3 font-medium">Zdanie</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleRules.map((rule) => (
                  <tr key={rule.ruleId} className="border-t border-line align-top">
                    <td className="py-2 pr-3">{targetLabel(rule, survey)}</td>
                    <td className="py-2 pr-3">
                      {rule.kind === "variable" ? (
                        rule.sentence
                      ) : (
                        <button type="button" className="text-left hover:underline" onClick={() => onOpen(rule)}>
                          {rule.sentence}
                        </button>
                      )}
                    </td>
                    <td className="py-2">{ruleStatus(rule, issues)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">Brak reguł.</p>
        )}
      </section>
    </div>
  );
}
