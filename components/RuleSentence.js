"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { TokenField } from "@/components/VariableInsert";
import { sourceOperators } from "@/lib/rules";
import {
  OPERATOR_LABELS,
  attributeOperators,
  availableSources,
  describeCondition,
  endLabel,
  pageLabel,
  questionLabel,
  variableOperators,
} from "@/lib/logicText";
import { fieldClass } from "@/lib/styles";

function freshValue(kind) {
  if (kind === "options") return [];
  if (kind === "between") return ["", ""];
  return "";
}

function operatorsFor(source) {
  if (source.attribute) return attributeOperators();
  if (source.variable) return variableOperators(source.variable);
  return sourceOperators(source.question.type);
}

function blankClause(source) {
  const operators = operatorsFor(source);
  const operator = operators[0];
  const id = source.attribute?.id || source.variable?.id || source.question.id;
  const type = source.attribute ? "attribute" : source.variable ? "variable" : "question";
  return {
    id: crypto.randomUUID(),
    source: { type, id },
    operator: operator?.id || "answered",
    value: freshValue(operator?.value),
  };
}

function clauseFromItem(item) {
  if (item.entry) return blankClause({ question: item.entry.question });
  if (item.attribute) return blankClause({ attribute: item.attribute });
  return blankClause({ variable: item.variable });
}

function sourceKey(source) {
  return `${source?.type || "question"}:${source?.id || ""}`;
}

export function ConditionEditor({ buttonLabel, sentenceLead, condition, onChange, survey, pageId, questionId, includePage = false, includeAll = false, variables = [], attributeKeys = [], disabled = false, plain = false }) {
  const sources = availableSources(survey, { pageId, questionId, includePage, includeAll, variables, attributeKeys });
  const flat = [
    ...sources.questions.map((entry) => ({ key: `question:${entry.question.id}`, entry })),
    ...sources.variables.map((variable) => ({ key: `variable:${variable.id}`, variable })),
    ...sources.attributes.map((attribute) => ({ key: `attribute:${attribute.id}`, attribute })),
  ];
  const empty = !condition?.clauses?.length;

  function emit(next) {
    if (!next?.clauses?.length) onChange(null);
    else onChange(next);
  }

  function addClause(groupIndex = -1) {
    const source = flat[0];
    if (!source) return;
    const clause = clauseFromItem(source);
    if (!condition) {
      onChange({ op: "and", clauses: [clause] });
      return;
    }
    if (groupIndex < 0) {
      emit({ ...condition, clauses: [...condition.clauses, clause] });
      return;
    }
    const clauses = condition.clauses.map((item, index) => (index === groupIndex && item.op ? { ...item, clauses: [...item.clauses, clause] } : item));
    emit({ ...condition, clauses });
  }

  function addGroup() {
    const source = flat[0];
    if (!source) return;
    const clause = clauseFromItem(source);
    const group = { id: crypto.randomUUID(), op: "or", clauses: [clause] };
    emit({ op: condition?.op || "and", clauses: [...(condition?.clauses || []), group] });
  }

  if (!flat.length) {
    if (!condition?.clauses?.length) {
      return <p className="text-xs text-muted">Warunek może korzystać tylko z wcześniejszych pytań i zmiennych.</p>;
    }
    return (
      <div className="space-y-2">
        <p className="text-sm leading-6">
          {sentenceLead} {describeCondition(condition, survey, variables)}
        </p>
        <p className="text-xs text-muted">Brak wcześniejszych pytań, więc tego warunku nie da się uzupełnić.</p>
        {disabled ? null : (
          <Button variant="danger" icon="trash" onClick={() => onChange(null)}>
            Usuń warunek
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {empty ? (
        disabled ? null : (
          <Button variant="secondary" icon="plus" onClick={() => addClause()}>
            {buttonLabel}
          </Button>
        )
      ) : (
        <div className={plain ? "space-y-3" : "space-y-3 rounded-xl bg-paper p-3"}>
          <div className={plain ? "flex flex-wrap items-center gap-2" : "flex flex-wrap items-center justify-between gap-2"}>
            {plain ? null : <p className="text-sm font-medium">{buttonLabel}</p>}
            <label className="text-xs text-muted">
              <span className="mr-2">Połączenie</span>
              <select
                className={fieldClass}
                disabled={disabled}
                value={condition.op === "or" ? "or" : "and"}
                onChange={(event) => emit({ ...condition, op: event.target.value })}
              >
                <option value="and">wszystkie warunki</option>
                <option value="or">dowolny warunek</option>
              </select>
            </label>
          </div>
          <p className="text-sm leading-6">
            {sentenceLead} {describeCondition(condition, survey, variables)}
          </p>
          <div className="space-y-2">
            {condition.clauses.map((clause, index) => (
              <ClauseRow
                key={clause.id || index}
                clause={clause}
                survey={survey}
                variables={variables}
                flat={flat}
                disabled={disabled}
                joiner={index > 0 ? (condition.op === "or" ? "lub" : "oraz") : ""}
                onChange={(next) => emit({ ...condition, clauses: condition.clauses.map((item, itemIndex) => (itemIndex === index ? next : item)) })}
                onRemove={() => emit({ ...condition, clauses: condition.clauses.filter((_, itemIndex) => itemIndex !== index) })}
                onAddInside={() => addClause(index)}
              />
            ))}
          </div>
          {disabled ? null : (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon="plus" onClick={() => addClause()}>
                Dodaj warunek
              </Button>
              <Button variant="ghost" icon="plus" onClick={addGroup}>
                Dodaj grupę
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ClauseRow({ clause, survey, variables, flat, disabled, joiner, onChange, onRemove, onAddInside }) {
  if (clause.op && Array.isArray(clause.clauses)) {
    return (
      <div className="space-y-2 rounded-xl border border-line bg-card p-3">
        {joiner ? <p className="text-xs font-medium uppercase tracking-wide text-muted">{joiner}</p> : null}
        <label className="block text-xs text-muted">
          <span className="mr-2">W grupie</span>
          <select className={fieldClass} disabled={disabled} value={clause.op === "or" ? "or" : "and"} onChange={(event) => onChange({ ...clause, op: event.target.value })}>
            <option value="and">wszystkie warunki</option>
            <option value="or">dowolny warunek</option>
          </select>
        </label>
        {clause.clauses.map((item, index) => (
          <Predicate
            key={item.id || index}
            clause={item}
            survey={survey}
            variables={variables}
            flat={flat}
            disabled={disabled}
            onChange={(next) => onChange({ ...clause, clauses: clause.clauses.map((entry, entryIndex) => (entryIndex === index ? next : entry)) })}
            onRemove={() => onChange({ ...clause, clauses: clause.clauses.filter((_, entryIndex) => entryIndex !== index) })}
          />
        ))}
        {disabled ? null : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="plus" onClick={onAddInside}>
              Dodaj warunek w grupie
            </Button>
            <Button variant="danger" icon="trash" onClick={onRemove}>
              Usuń grupę
            </Button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div>
      {joiner ? <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{joiner}</p> : null}
      <Predicate clause={clause} survey={survey} variables={variables} flat={flat} disabled={disabled} onChange={onChange} onRemove={onRemove} />
    </div>
  );
}

function Predicate({ clause, survey, variables, flat, disabled, onChange, onRemove }) {
  const selected = flat.find((item) => item.key === sourceKey(clause.source)) || null;
  const operators = selected ? operatorsFor(selected.entry ? { question: selected.entry.question } : selected.attribute ? { attribute: selected.attribute } : { variable: selected.variable }) : [];
  const spec = operators.find((item) => item.id === clause.operator) || operators[0];
  const question = selected?.entry?.question;

  function chooseSource(key) {
    const next = flat.find((item) => item.key === key);
    if (!next) return;
    onChange(clauseFromItem(next));
  }

  function chooseOperator(operator) {
    const nextSpec = operators.find((item) => item.id === operator);
    onChange({ ...clause, operator, value: freshValue(nextSpec?.value) });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={fieldClass} disabled={disabled} value={sourceKey(clause.source)} onChange={(event) => chooseSource(event.target.value)}>
        {selected ? null : <option value={sourceKey(clause.source)}>usunięte źródło</option>}
        {flat.map((item) => (
          <option key={item.key} value={item.key}>
            {item.entry ? questionLabel(item.entry, survey) : item.attribute ? `Atrybut: ${item.attribute.name}` : item.variable.name}
          </option>
        ))}
      </select>
      <select className={fieldClass} disabled={disabled || !operators.length} value={clause.operator} onChange={(event) => chooseOperator(event.target.value)}>
        {operators.some((item) => item.id === clause.operator) ? null : <option value={clause.operator}>{OPERATOR_LABELS[clause.operator] || "nieobsługiwany"}</option>}
        {operators.map((item) => (
          <option key={item.id} value={item.id}>
            {OPERATOR_LABELS[item.id] || item.id}
          </option>
        ))}
      </select>
      <ValueField question={question} spec={spec} value={clause.value} disabled={disabled} onChange={(value) => onChange({ ...clause, value })} />
      {disabled ? null : (
        <Button variant="danger" icon="trash" onClick={onRemove}>
          Usuń
        </Button>
      )}
    </div>
  );
}

function ValueField({ question, spec, value, disabled, onChange }) {
  if (!spec || spec.value === "none") return null;
  if (spec.value === "options") {
    const selected = new Set(Array.isArray(value) ? value : []);
    return (
      <div className="flex flex-wrap gap-2">
        {(question?.options || []).map((option) => (
          <label key={option.id} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              disabled={disabled}
              checked={selected.has(option.id)}
              onChange={(event) => {
                const next = new Set(selected);
                if (event.target.checked) next.add(option.id);
                else next.delete(option.id);
                onChange([...next]);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
    );
  }
  if (spec.value === "between") {
    const bounds = Array.isArray(value) ? value : ["", ""];
    return (
      <span className="flex items-center gap-2">
        <input className={`${fieldClass} w-24`} disabled={disabled} type="number" value={bounds[0] ?? ""} onChange={(event) => onChange([event.target.value, bounds[1] ?? ""])} />
        <span className="text-sm text-muted">a</span>
        <input className={`${fieldClass} w-24`} disabled={disabled} type="number" value={bounds[1] ?? ""} onChange={(event) => onChange([bounds[0] ?? "", event.target.value])} />
      </span>
    );
  }
  const type = spec.value === "number" ? "number" : spec.value === "date" ? "date" : "text";
  return <input className={`${fieldClass} w-40`} disabled={disabled} type={type} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />;
}

export function PageLogic({ page, survey, variables = [], attributeKeys = [], menu = null, disabled = false, onChange }) {
  const pages = survey.pages || [];
  const index = pages.findIndex((item) => item.id === page.id);
  const later = pages.filter((_, itemIndex) => itemIndex > index);
  const jumps = page.jumps || [];
  const sources = availableSources(survey, { pageId: page.id, includePage: true, variables, attributeKeys });
  const canAddJump = sources.questions.length > 0 || sources.variables.length > 0 || sources.attributes.length > 0;

  function patchJump(id, next) {
    onChange({ jumps: jumps.map((jump) => (jump.id === id ? next : jump)) });
  }

  function addJump() {
    const first = sources.questions[0]
      ? { entry: sources.questions[0] }
      : sources.variables[0]
        ? { variable: sources.variables[0] }
        : sources.attributes[0]
          ? { attribute: sources.attributes[0] }
          : null;
    if (!first) return;
    const clause = clauseFromItem(first);
    const target = later[0] ? { type: "page", id: later[0].id } : { type: "end", id: "complete" };
    onChange({ jumps: [...jumps, { id: crypto.randomUUID(), when: { op: "and", clauses: [clause] }, target }] });
  }

  function moveJump(id, direction) {
    const from = jumps.findIndex((jump) => jump.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= jumps.length) return;
    const next = [...jumps];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange({ jumps: next });
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-card p-5">
      <div>
        <h2 className="text-sm font-medium">{pageLabel(survey, page.id)}</h2>
        <p className="mt-1 text-xs text-muted">Najpierw sprawdzany jest warunek strony, potem widoczność pytań od góry do dołu, a na końcu skoki. Pierwsza pasująca reguła wygrywa.</p>
      </div>
      <TokenField label="Opis strony" multiline rows={2} value={page.description || ""} disabled={disabled} maxLength={1000} placeholder="Opcjonalny" menu={menu} onChange={(description) => onChange({ description })} />
      <ConditionEditor
        buttonLabel="Dodaj warunek strony"
        sentenceLead="Pokaż tę stronę, jeśli"
        condition={page.displayCondition}
        onChange={(displayCondition) => onChange({ displayCondition })}
        survey={survey}
        pageId={page.id}
        variables={variables}
        attributeKeys={attributeKeys}
        disabled={disabled}
      />
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">Skoki</p>
          {disabled || !canAddJump ? null : (
            <Button variant="secondary" icon="plus" onClick={addJump}>
              Dodaj skok
            </Button>
          )}
        </div>
        {jumps.map((jump, jumpIndex) => (
          <div key={jump.id} className="space-y-3 rounded-xl bg-paper p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Po tej stronie przejdź do</span>
              <select
                className={fieldClass}
                disabled={disabled}
                value={jump.target?.type === "page" ? `page:${jump.target.id}` : jump.target?.type === "end" ? `end:${jump.target.id}` : "legacy"}
                onChange={(event) => {
                  const [type, id] = event.target.value.split(":");
                  patchJump(jump.id, { ...jump, target: { type, id }, legacyNote: undefined });
                }}
              >
                {jump.target?.type === "legacy" ? <option value="legacy">Nieobsługiwany skok</option> : null}
                {later.map((item) => (
                  <option key={item.id} value={`page:${item.id}`}>
                    {pageLabel(survey, item.id)}
                  </option>
                ))}
                <option value="end:complete">{endLabel("complete")}</option>
                <option value="end:screenout">{endLabel("screenout")}</option>
              </select>
              {disabled ? null : (
                <>
                  <Button variant="ghost" icon="arrow-up" aria-label="Przesuń skok wyżej" disabled={jumpIndex === 0} onClick={() => moveJump(jump.id, -1)} />
                  <Button variant="ghost" icon="arrow-down" aria-label="Przesuń skok niżej" disabled={jumpIndex === jumps.length - 1} onClick={() => moveJump(jump.id, 1)} />
                  <Button variant="danger" icon="trash" onClick={() => onChange({ jumps: jumps.filter((item) => item.id !== jump.id) })}>
                    Usuń skok
                  </Button>
                </>
              )}
            </div>
            {jump.legacyNote ? <p className="text-xs text-muted">{jump.legacyNote}</p> : null}
            <ConditionEditor
              buttonLabel="Dodaj warunek skoku"
              sentenceLead="jeśli"
              condition={jump.when}
              onChange={(when) => {
                if (!when?.clauses?.length) onChange({ jumps: jumps.filter((item) => item.id !== jump.id) });
                else patchJump(jump.id, { ...jump, when });
              }}
              survey={survey}
              pageId={page.id}
              includePage
              variables={variables}
              attributeKeys={attributeKeys}
              disabled={disabled}
            />
          </div>
        ))}
        <p className="text-xs text-muted">W przeciwnym razie: następna strona.</p>
      </div>
    </section>
  );
}

export function RuleImpactDialog({ impact, onCancel }) {
  useEffect(() => {
    if (!impact) return undefined;
    function onKey(event) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [impact, onCancel]);

  if (!impact) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="presentation" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rule-impact-title"
        className="w-full max-w-lg rounded-2xl border border-line bg-card p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="rule-impact-title" className="text-base font-semibold">
          {impact.title}
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          {impact.rules.map((rule) => (
            <li key={rule.ruleId}>{rule.sentence}</li>
          ))}
        </ul>
        {impact.note ? <p className="mt-3 text-sm text-muted">{impact.note}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="danger" icon="trash" onClick={impact.apply}>
            Usuń też te klauzule
          </Button>
          <Button variant="secondary" icon="undo" onClick={onCancel}>
            Anuluj
          </Button>
        </div>
      </div>
    </div>
  );
}
