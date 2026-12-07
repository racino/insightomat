"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useT } from "@/components/locale";
import { Icon } from "@/components/icons";
import { api, Button, Notice } from "@/components/ui";
const RESULT_OPERATOR_LABELS = {
  in: "is one of",
  not_in: "is not any of",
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
import { CLAUSE_LIMIT, bindClauses, hasCriteria, readFilters, resultOperators, withQuery } from "@/lib/resultFilter";
import { buttonClass, fieldClass } from "@/lib/styles";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function sizedField(width) {
  return fieldClass.replace("w-full", width);
}

function freshValue(kind) {
  if (kind === "options") return [];
  if (kind === "between") return ["", ""];
  return "";
}

function blankClause(question) {
  const operators = resultOperators(question.type);
  const operator = operators.find((item) => item.value !== "options" || question.options?.length) || operators[0];
  return {
    source: { type: "question", id: question.id },
    operator: operator?.id || "answered",
    value: freshValue(operator?.value),
  };
}

function droppedText(count, t) {
  if (count === 1) return t("Skipped one clause that does not match survey questions.");
  return t("Skipped {count} clauses that do not match survey questions.", { count });
}

function ClauseValue({ question, spec, value, onChange, t }) {
  if (!spec || spec.value === "none") return null;
  if (spec.value === "options") {
    const selected = new Set(Array.isArray(value) ? value : []);
    return (
      <div className="flex max-h-40 flex-wrap gap-2 overflow-auto">
        {(question?.options || []).map((option) => (
          <label key={option.id} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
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
        <input className={sizedField("w-24")} type="number" aria-label={t("From")} value={bounds[0] ?? ""} onChange={(event) => onChange([event.target.value, bounds[1] ?? ""])} />
        <span className="text-sm text-muted">{t("to")}</span>
        <input className={sizedField("w-24")} type="number" aria-label={t("To")} value={bounds[1] ?? ""} onChange={(event) => onChange([bounds[0] ?? "", event.target.value])} />
      </span>
    );
  }
  const type = spec.value === "number" ? "number" : spec.value === "date" ? "date" : "text";
  return (
    <input
      className={sizedField("w-40")}
      type={type}
      aria-label={t("Value")}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function FilterCard({ surveyId, collectors, questions, savedFilters, canWrite }) {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const parsed = readFilters(searchParams);
  const initial = bindClauses(questions, parsed.clauses);
  const dropped = parsed.dropped + parsed.clauses.length - initial.clauses.length;
  const [collector, setCollector] = useState(parsed.collector);
  const [from, setFrom] = useState(parsed.from);
  const [to, setTo] = useState(parsed.to);
  const [op, setOp] = useState(parsed.op);
  const [clauses, setClauses] = useState(initial.clauses);
  const [saved, setSaved] = useState(parsed.saved);
  const [name, setName] = useState("");
  const [naming, setNaming] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  const knownSaved = savedFilters.some((item) => item.id === saved);
  const showSave = canWrite && hasCriteria({ collector, from, to, clauses });

  function updateClause(index, next) {
    setClauses((current) => current.map((clause, clauseIndex) => (clauseIndex === index ? next : clause)));
  }

  function collect({ allowEmpty = false } = {}) {
    if ((from && !DAY.test(from)) || (to && !DAY.test(to))) {
      setError(t("Please use date format YYYY-MM-DD"));
      return null;
    }
    if (from && to && from > to) {
      setError(t("From date is after to date"));
      return null;
    }
    const bound = bindClauses(questions, clauses);
    if (bound.dropped) {
      setError(t("Fill in the clause or remove it"));
      return null;
    }
    const criteria = {
      collector,
      from,
      to,
      op: bound.clauses.length && op === "or" ? "or" : "and",
      clauses: bound.clauses,
    };
    if (!allowEmpty && !hasCriteria(criteria)) {
      setError(t("Enter filter criteria"));
      return null;
    }
    setError("");
    return criteria;
  }

  function filter(event) {
    event.preventDefault();
    const criteria = collect({ allowEmpty: true });
    if (!criteria) return;
    router.push(withQuery(pathname, { ...criteria, saved: knownSaved ? saved : "" }));
  }

  function chooseSaved(id) {
    if (!id) {
      setSaved("");
      if ((from && !DAY.test(from)) || (to && !DAY.test(to)) || (from && to && from > to)) return;
      const bound = bindClauses(questions, clauses);
      if (bound.dropped) return;
      router.push(withQuery(pathname, {
        collector,
        from,
        to,
        op: bound.clauses.length && op === "or" ? "or" : "and",
        clauses: bound.clauses,
        saved: "",
      }));
      return;
    }
    const filterItem = savedFilters.find((item) => item.id === id);
    if (!filterItem) return;
    router.push(withQuery(pathname, {
      collector: filterItem.collector,
      from: filterItem.from,
      to: filterItem.to,
      op: filterItem.op,
      clauses: filterItem.clauses,
      saved: filterItem.id,
    }));
  }

  async function save(event) {
    event.preventDefault();
    const criteria = collect();
    if (!criteria) return;
    const label = name.trim();
    if (!knownSaved && !label) {
      setError(t("Enter filter name"));
      return;
    }
    setPending(true);
    setError("");
    try {
      if (knownSaved) {
        await api(`/api/settings/result-filters/${saved}`, { method: "PATCH", body: criteria });
        router.push(withQuery(pathname, { ...criteria, saved }));
      } else {
        const data = await api("/api/settings/result-filters", { method: "POST", body: { surveyId, name: label, ...criteria } });
        setName("");
        router.push(withQuery(pathname, { ...criteria, saved: data.filter.id }));
      }
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-card p-4">
      <form className="space-y-4" onSubmit={filter}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{t("Collector")}</span>
            <select className={fieldClass} value={collector} onChange={(event) => setCollector(event.target.value)}>
              <option value="">{t("All")}</option>
              {collector && !collectors.some((item) => item.id === collector) ? <option value={collector}>{t("Deleted collector")}</option> : null}
              {collectors.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{t("From")}</span>
            <input className={fieldClass} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{t("To")}</span>
            <input className={fieldClass} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </label>
        </div>
        {questions.length ? (
          <div className="space-y-3">
            {clauses.length > 1 ? (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">{t("Combining")}</span>
                <select className={fieldClass} value={op === "or" ? "or" : "and"} onChange={(event) => setOp(event.target.value)}>
                  <option value="and">{t("all conditions")}</option>
                  <option value="or">{t("any condition")}</option>
                </select>
              </label>
            ) : null}
            {clauses.map((clause, index) => {
              const question = questionsById.get(clause.source.id);
              const operators = question ? resultOperators(question.type) : [];
              const spec = operators.find((item) => item.id === clause.operator) || operators[0];
              return (
                <div key={`${clause.source.id}-${index}`} className="flex flex-wrap items-center gap-2">
                  <select
                    className={sizedField("min-w-56 flex-1")}
                    aria-label={t("Question")}
                    value={clause.source.id}
                    onChange={(event) => {
                      const next = questionsById.get(event.target.value);
                      if (next) updateClause(index, blankClause(next));
                    }}
                  >
                    {question ? null : <option value={clause.source.id}>{t("Deleted question")}</option>}
                    {questions.map((item) => (
                      <option key={item.id} value={item.id}>{item.label}</option>
                    ))}
                  </select>
                  <select
                    className={sizedField("w-56")}
                    aria-label={t("Condition")}
                    value={clause.operator}
                    onChange={(event) => {
                      const nextSpec = operators.find((item) => item.id === event.target.value);
                      updateClause(index, { ...clause, operator: event.target.value, value: freshValue(nextSpec?.value) });
                    }}
                  >
                    {operators.map((item) => (
                      <option key={item.id} value={item.id}>{t(RESULT_OPERATOR_LABELS[item.id] || item.id)}</option>
                    ))}
                  </select>
                  <ClauseValue question={question} spec={spec} value={clause.value} t={t} onChange={(value) => updateClause(index, { ...clause, value })} />
                  <Button
                    variant="danger"
                    icon="trash"
                    onClick={() => setClauses((current) => current.filter((_, clauseIndex) => clauseIndex !== index))}
                  >
                    {t("Remove")}
                  </Button>
                </div>
              );
            })}
            {clauses.length < CLAUSE_LIMIT ? (
              <Button variant="secondary" icon="plus" onClick={() => questions[0] && setClauses((current) => [...current, blankClause(questions[0])])}>
                {t("Add condition")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {dropped ? <Notice tone="info">{droppedText(dropped, t)}</Notice> : null}
        {error ? <Notice>{error}</Notice> : null}
        <div className="flex flex-wrap items-end gap-3">
          <Button icon="filter" type="submit">{t("Filter")}</Button>
          <Link className={buttonClass("secondary")} href={pathname}><Icon name="eraser" />{t("Clear")}</Link>
          {savedFilters.length ? (
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">{t("Saved filter")}</span>
              <select className={fieldClass} value={knownSaved ? saved : ""} onChange={(event) => chooseSaved(event.target.value)}>
                <option value="">{t("Choose")}</option>
                {savedFilters.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          {showSave && !knownSaved && !naming ? (
            <Button icon="check" type="button" onClick={() => setNaming(true)}>{t("Save filter")}</Button>
          ) : null}
        </div>
      </form>
      {showSave && knownSaved ? (
        <form onSubmit={save}>
          <Button icon="check" type="submit" disabled={pending}>
            {pending ? t("Saving…") : t("Save")}
          </Button>
        </form>
      ) : null}
      {showSave && !knownSaved && naming ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={save}>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">{t("Filter name")}</span>
            <input className={fieldClass} maxLength={80} value={name} autoFocus onChange={(event) => setName(event.target.value)} />
          </label>
          <Button icon="check" type="submit" disabled={pending || !name.trim()}>
            {pending ? t("Saving…") : t("Save filter")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

export function AnalysisBar({ surveyId, collectors = [], questions = [], savedFilters = [], canWrite = false }) {
  const { t } = useT();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = new URLSearchParams(searchParams.toString());
  query.delete("page");
  const suffix = query.toString();
  const tabs = [
    { href: `/surveys/${surveyId}/results`, label: t("Responses"), exact: true },
    { href: `/surveys/${surveyId}/results/charts`, label: t("Charts"), exact: false },
  ];

  return (
    <div className="space-y-4">
      <nav className="flex gap-1 overflow-auto border-b border-line">
        {tabs.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          const href = suffix ? `${tab.href}?${suffix}` : tab.href;
          return (
            <Link
              key={tab.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <FilterCard
        key={searchParams.toString()}
        surveyId={surveyId}
        collectors={collectors}
        questions={questions}
        savedFilters={savedFilters}
        canWrite={canWrite}
      />
    </div>
  );
}
