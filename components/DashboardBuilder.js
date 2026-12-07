"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/components/locale";
import { DashboardChart } from "@/components/DashboardChart";
import { Icon } from "@/components/icons";
import { Button, Notice, SelectField, TextField } from "@/components/ui";
import { allowedViz, blankWidget, defaultViz, filterOperators, widgetSize } from "@/lib/dashboardQuery";
import { buttonClass, cardClass } from "@/lib/styles";

const OPERATOR_KEYS = {
  in: "Is one of",
  not_in: "Is not",
  answered: "Has a value",
  not_answered: "Has no value",
  eq: "Equals",
  neq: "Not equal",
  lt: "Less than",
  lte: "Not more than",
  gt: "More than",
  gte: "Not less than",
  between: "Between",
  contains: "Contains",
  empty: "Is empty",
  not_empty: "Is not empty",
};

function questionChoices(properties, kind) {
  return (properties.questions || []).filter((question) => {
    if (kind === "distribution") return question.distribution;
    if (kind === "nps") return question.nps;
    if (kind === "sentiment") return question.sentiment;
    if (kind === "breakdown") return question.breakdown;
    return false;
  });
}

function labelsFor(query, properties, t) {
  const question = (properties.questions || []).find((item) => item.surveyId === query.measure.surveyId && item.id === query.measure.questionId);
  let breakdown = "";
  let breakdownNamed = false;
  if (query.breakdown.kind === "branch") {
    breakdown = (properties.branchFields || []).find((item) => item.id === query.breakdown.key)?.label?.toLowerCase() || t("branch");
    breakdownNamed = Boolean(query.breakdown.key);
  } else if (query.breakdown.kind === "param") {
    breakdown = (properties.params || []).find((item) => item.id === query.breakdown.key)?.label || query.breakdown.key || t("hidden field");
    breakdownNamed = Boolean(query.breakdown.key || query.breakdown.key === 0);
  } else if (query.breakdown.kind === "attribute") {
    breakdown = (properties.attributes || []).find((item) => item.id === query.breakdown.key)?.label || query.breakdown.key || t("attribute");
    breakdownNamed = Boolean(query.breakdown.key);
  } else if (query.breakdown.kind === "question") {
    breakdown = (properties.questions || []).find((item) => item.surveyId === query.breakdown.surveyId && item.id === query.breakdown.questionId)?.title || t("question");
    breakdownNamed = Boolean(query.breakdown.questionId);
  } else if (query.breakdown.kind === "time") breakdown = t("time");
  else if (query.breakdown.kind === "survey") breakdown = t("survey");
  else if (query.breakdown.kind === "collector") breakdown = t("collector");
  else if (query.breakdown.kind === "locale") breakdown = t("locale");
  else if (query.breakdown.kind === "topic") breakdown = t("topic");
  return { question: question?.title || "", breakdown, breakdownNamed };
}

function suggestWidgetTitle(query, properties, t) {
  const { question, breakdown, breakdownNamed } = labelsFor(query, properties, t);
  const measure = query?.measure?.kind || "count";
  const breakdownKind = query?.breakdown?.kind || "none";
  const base = {
    count: t("Response count"),
    duration: t("Average completion time"),
    distribution: question || t("Question"),
    nps: `NPS · ${question || t("Question")}`,
    sentiment: `${t("Sentiment")} · ${question || t("Question")}`,
  }[measure] || t("Chart");
  if (breakdownKind === "none") return base;
  return breakdownNamed ? `${base} · ${breakdown}` : t("{base} by {by}", { base, by: breakdown });
}

function freshBreakdown(kind) {
  return { kind, key: "", surveyId: "", questionId: "", interval: "" };
}

function blockReason(query, t) {
  if (["distribution", "nps", "sentiment"].includes(query.measure.kind) && !query.measure.questionId) return t("Choose question");
  if (query.breakdown.kind === "param" && !query.breakdown.key) return t("Choose a field");
  if (query.breakdown.kind === "attribute" && !query.breakdown.key) return t("Choose an attribute");
  if (query.breakdown.kind === "branch" && !query.breakdown.key) return t("Choose branch field");
  if (query.breakdown.kind === "question" && !query.breakdown.questionId) return t("Choose question for breakdown");
  return "";
}

function sourceCatalog(properties, t) {
  const items = [];
  for (const question of properties.questions || []) {
    const textual = ["short_text", "long_text", "email", "date", "probe"].includes(question.type);
    if (!question.distribution && !question.nps && question.type !== "branch" && !textual) continue;
    items.push({
      value: `question:${question.surveyId}:${question.id}`,
      label: `${question.surveyTitle} · ${question.title}`,
      source: { type: "question", surveyId: question.surveyId, id: question.id, questionId: "" },
      questionType: question.type,
      options: question.options || [],
    });
  }
  for (const param of properties.params || []) {
    items.push({
      value: `param:${param.id}`,
      label: t("Hidden field · {label}", { label: param.label || param.id }),
      source: { type: "param", surveyId: "", id: param.id, questionId: "" },
    });
  }
  for (const attribute of properties.attributes || []) {
    items.push({
      value: `attribute:${attribute.id}`,
      label: t("Attribute · {label}", { label: attribute.label || attribute.id }),
      source: { type: "attribute", surveyId: "", id: attribute.id, questionId: "" },
    });
  }
  for (const field of properties.branchFields || []) {
    items.push({
      value: `branch:${field.id}`,
      label: t("Branch · {label}", { label: field.label }),
      source: { type: "branch", surveyId: "", id: field.id, questionId: "" },
    });
  }
  return items;
}

function encodeSource(source = {}) {
  if (source.type === "question") return `question:${source.surveyId}:${source.id}`;
  if (source.type === "branch") return `branch:${source.id}`;
  return `${source.type || ""}:${source.id || ""}`;
}

export function DashboardBuilder({ properties, range, widget, pending = false, onSave, onCancel }) {
  const { t } = useT();
  const VIZ = useMemo(() => [
    { id: "kpi", label: "KPI", icon: "chart" },
    { id: "line", label: t("Trend"), icon: "trend" },
    { id: "area", label: t("Trend layer"), icon: "area" },
    { id: "bar", label: t("Bar"), icon: "chart" },
    { id: "barHorizontal", label: t("Ranking"), icon: "chart" },
    { id: "stackedBar", label: t("Composition"), icon: "stack" },
    { id: "donut", label: t("Donut"), icon: "donut" },
    { id: "table", label: t("Table"), icon: "table" },
    { id: "nps", label: "NPS", icon: "gauge" },
    { id: "sentiment", label: t("Sentiment"), icon: "trend" },
  ], [t]);
  const MEASURES = useMemo(() => [
    { id: "count", label: t("Response count") },
    { id: "duration", label: t("Average completion time") },
    { id: "distribution", label: t("Response distribution") },
    { id: "nps", label: t("NPS score") },
    { id: "sentiment", label: t("Sentiment") },
  ], [t]);
  const BREAKDOWNS = useMemo(() => [
    { id: "none", label: t("None") },
    { id: "time", label: t("Time") },
    { id: "survey", label: t("Survey") },
    { id: "collector", label: t("Collect") },
    { id: "locale", label: t("Language") },
    { id: "param", label: t("Hidden field") },
    { id: "attribute", label: t("Respondent attribute") },
    { id: "branch", label: t("Branch") },
    { id: "question", label: t("Question answer") },
    { id: "topic", label: t("Sentiment topic") },
  ], [t]);
  const INTERVALS = useMemo(() => [
    { id: "", label: t("Automatic") },
    { id: "day", label: t("Day") },
    { id: "week", label: t("Week") },
    { id: "month", label: t("Month") },
  ], [t]);
  const titleTouched = useRef(Boolean(widget?.id));
  const [draft, setDraft] = useState(() => widget || blankWidget());
  const [preview, setPreview] = useState(widget?.result || null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const sources = useMemo(() => sourceCatalog(properties, t), [properties, t]);
  const allowed = allowedViz(draft.query);
  const question = (properties.questions || []).find((item) => item.surveyId === draft.query.measure.surveyId && item.id === draft.query.measure.questionId);
  const reason = blockReason(draft.query, t);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const previewKey = JSON.stringify({ query: draft.query, viz: draft.viz, range });

  function commit(recipe) {
    setDraft((current) => {
      const next = recipe(current);
      const shapeChanged = next.query.measure.kind !== current.query.measure.kind || next.query.breakdown.kind !== current.query.breakdown.kind;
      const viz = !shapeChanged && allowedViz(next.query).includes(next.viz) ? next.viz : defaultViz(next.query);
      const title = titleTouched.current ? next.title : suggestWidgetTitle(next.query, properties, t);
      return { ...next, viz, title, size: widgetSize(viz) };
    });
  }

  useEffect(() => {
    if (reason) {
      setPreview(null);
      setError("");
      return undefined;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/dashboards/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ range, widget: draftRef.current }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || t("Could not compute preview"));
        const first = data.widgets?.[0];
        setPreview(first?.result || null);
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [previewKey, reason, range]);

  const breakdowns = BREAKDOWNS.filter((item) => {
    if (item.id === "topic") return draft.query.measure.kind === "sentiment" && !draft.query.measure.topicId;
    if (item.id === "param") return (properties.params || []).length > 0;
    if (item.id === "attribute") return (properties.attributes || []).length > 0;
    if (item.id === "question") return questionChoices(properties, "breakdown").some((entry) => entry.surveyId !== draft.query.measure.surveyId || entry.id !== draft.query.measure.questionId);
    if (item.id === "survey") return (properties.surveys || []).length > 1;
    return true;
  });
  const measureQuestions = questionChoices(properties, draft.query.measure.kind);
  const surveysInMeasure = [...new Map(measureQuestions.map((item) => [item.surveyId, item.surveyTitle])).entries()];
  const breakdownQuestions = questionChoices(properties, "breakdown").filter((item) => item.surveyId !== draft.query.measure.surveyId || item.id !== draft.query.measure.questionId);
  const breakdownSurveys = [...new Map(breakdownQuestions.map((item) => [item.surveyId, item.surveyTitle])).entries()];
  const showInterval = draft.query.breakdown.kind === "time" || draft.viz === "line" || draft.viz === "area" || draft.viz === "kpi";

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="space-y-5">
        <TextField
          label={t("Title")}
          value={draft.title}
          onChange={(event) => {
            titleTouched.current = true;
            setDraft((current) => ({ ...current, title: event.target.value }));
          }}
        />
        <div>
          <p className="mb-1.5 text-sm font-medium">{t("Presentation")}</p>
          <div className="flex flex-wrap gap-2">
            {VIZ.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={!allowed.includes(item.id)}
                aria-pressed={draft.viz === item.id}
                className={buttonClass(draft.viz === item.id ? "primary" : "secondary", "px-2.5")}
                onClick={() => setDraft((current) => ({ ...current, viz: item.id, size: widgetSize(item.id) }))}
              >
                <Icon name={item.icon} />
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <SelectField
          label={t("Measure")}
          value={draft.query.measure.kind}
          onChange={(event) => commit((current) => ({
            ...current,
            query: { ...current.query, measure: { kind: event.target.value, surveyId: "", questionId: "", topicId: "" } },
          }))}
        >
          {MEASURES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </SelectField>
        {draft.query.measure.kind !== "count" && draft.query.measure.kind !== "duration" ? (
          <SelectField
            label={t("Question")}
            value={draft.query.measure.questionId ? `${draft.query.measure.surveyId}:${draft.query.measure.questionId}` : ""}
            onChange={(event) => {
              const [surveyId, questionId] = event.target.value.split(":");
              commit((current) => ({
                ...current,
                query: {
                  ...current.query,
                  measure: { ...current.query.measure, surveyId: surveyId || "", questionId: questionId || "", topicId: "" },
                  breakdown: current.query.breakdown.surveyId && surveyId && current.query.breakdown.surveyId !== surveyId ? freshBreakdown("none") : current.query.breakdown,
                },
              }));
            }}
          >
            <option value="">{t("Choose question")}</option>
            {surveysInMeasure.map(([surveyId, title]) => (
              <optgroup key={surveyId} label={title}>
                {measureQuestions.filter((item) => item.surveyId === surveyId).map((item) => (
                  <option key={item.id} value={`${item.surveyId}:${item.id}`}>{item.title}</option>
                ))}
              </optgroup>
            ))}
          </SelectField>
        ) : null}
        {draft.query.measure.kind === "sentiment" && question?.topics?.length ? (
          <SelectField
            label={t("Topic")}
            value={draft.query.measure.topicId}
            onChange={(event) => commit((current) => ({
              ...current,
              query: {
                ...current.query,
                measure: { ...current.query.measure, topicId: event.target.value },
                breakdown: event.target.value && current.query.breakdown.kind === "topic" ? freshBreakdown("none") : current.query.breakdown,
              },
            }))}
          >
            <option value="">{t("All topics")}</option>
            {question.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
          </SelectField>
        ) : null}
        <SelectField
          label={t("Breakdown")}
          value={draft.query.breakdown.kind}
          onChange={(event) => commit((current) => ({ ...current, query: { ...current.query, breakdown: freshBreakdown(event.target.value) } }))}
        >
          {breakdowns.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </SelectField>
        {draft.query.breakdown.kind === "param" ? (
          <SelectField label={t("Hidden field")} value={draft.query.breakdown.key} onChange={(event) => commit((current) => ({ ...current, query: { ...current.query, breakdown: { ...current.query.breakdown, key: event.target.value } } }))}>
            <option value="">{t("Choose a field")}</option>
            {(properties.params || []).map((item) => <option key={item.id} value={item.id}>{item.label || item.id}</option>)}
          </SelectField>
        ) : null}
        {draft.query.breakdown.kind === "attribute" ? (
          <SelectField label={t("Attribute")} value={draft.query.breakdown.key} onChange={(event) => commit((current) => ({ ...current, query: { ...current.query, breakdown: { ...current.query.breakdown, key: event.target.value } } }))}>
            <option value="">{t("Choose an attribute")}</option>
            {(properties.attributes || []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </SelectField>
        ) : null}
        {draft.query.breakdown.kind === "branch" ? (
          <>
            <SelectField label={t("Branch field")} value={draft.query.breakdown.key} onChange={(event) => commit((current) => ({ ...current, query: { ...current.query, breakdown: { ...current.query.breakdown, key: event.target.value } } }))}>
              <option value="">{t("Choose a field")}</option>
              {(properties.branchFields || []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </SelectField>
            <SelectField
              label={t("Branch source")}
              value={draft.query.breakdown.questionId ? `${draft.query.breakdown.surveyId}:${draft.query.breakdown.questionId}` : ""}
              onChange={(event) => {
                const [surveyId, questionId] = event.target.value.split(":");
                commit((current) => ({ ...current, query: { ...current.query, breakdown: { ...current.query.breakdown, surveyId: surveyId || "", questionId: questionId || "" } } }));
              }}
            >
              <option value="">{t("First branch question")}</option>
              {(properties.branchQuestions || []).map((item) => (
                <option key={`${item.surveyId}:${item.id}`} value={`${item.surveyId}:${item.id}`}>{item.surveyTitle} · {item.title}</option>
              ))}
            </SelectField>
          </>
        ) : null}
        {draft.query.breakdown.kind === "question" ? (
          <SelectField
            label={t("Breakdown question")}
            value={draft.query.breakdown.questionId ? `${draft.query.breakdown.surveyId}:${draft.query.breakdown.questionId}` : ""}
            onChange={(event) => {
              const [surveyId, questionId] = event.target.value.split(":");
              commit((current) => ({ ...current, query: { ...current.query, breakdown: { ...current.query.breakdown, surveyId: surveyId || "", questionId: questionId || "" } } }));
            }}
          >
            <option value="">{t("Choose question")}</option>
            {breakdownSurveys.map(([surveyId, title]) => (
              <optgroup key={surveyId} label={title}>
                {breakdownQuestions.filter((item) => item.surveyId === surveyId).map((item) => (
                  <option key={item.id} value={`${item.surveyId}:${item.id}`}>{item.title}</option>
                ))}
              </optgroup>
            ))}
          </SelectField>
        ) : null}
        {showInterval ? (
          <SelectField label={t("Time axis")} value={draft.query.breakdown.interval || ""} onChange={(event) => commit((current) => ({ ...current, query: { ...current.query, breakdown: { ...current.query.breakdown, interval: event.target.value } } }))}>
            {INTERVALS.map((item) => <option key={item.id || "auto"} value={item.id}>{item.label}</option>)}
          </SelectField>
        ) : null}
        <FilterEditor t={t} properties={properties} sources={sources} filters={draft.query.filters} onChange={(filters) => commit((current) => ({ ...current, query: { ...current.query, filters } }))} />
        <div className="flex flex-wrap gap-2">
          <Button icon="check" disabled={pending || Boolean(reason)} onClick={() => onSave({
            ...draft,
            query: {
              ...draft.query,
              filters: {
                ...draft.query.filters,
                clauses: (draft.query.filters.clauses || []).filter((clause) => {
                  if (!clause?.source?.id || !clause.operator) return false;
                  if (["answered", "not_answered", "empty", "not_empty"].includes(clause.operator)) return true;
                  if (Array.isArray(clause.value)) return clause.value.length > 0 && clause.value.every((item) => item !== "" && item != null);
                  return String(clause.value ?? "").trim() !== "";
                }),
              },
            },
          })}>{pending ? t("Saving…") : t("Save tile")}</Button>
          <Button variant="secondary" icon="x" onClick={onCancel}>{t("Cancel")}</Button>
        </div>
      </div>
      <div className={cardClass}>
        <p className="text-sm font-medium">{draft.title || t("Preview")}</p>
        <div className={`mt-4 ${loading ? "opacity-60" : ""}`}>
          {reason ? <p className="py-8 text-center text-sm text-muted">{reason}</p> : loading && !preview ? <p className="py-8 text-center text-sm text-muted">{t("Computing…")}</p> : <DashboardChart viz={draft.viz} result={preview} />}
        </div>
        {error ? <div className="mt-4"><Notice>{error}</Notice></div> : null}
      </div>
    </div>
  );
}

function FilterEditor({ t, properties, sources, filters, onChange }) {
  const clauses = filters.clauses || [];
  function update(next) {
    onChange({ ...filters, ...next });
  }
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{t("Tile filters")}</p>
      <SelectField label={t("Surveys")} multiple size={Math.min(4, Math.max((properties.surveys || []).length, 2))} value={filters.surveyIds || []} onChange={(event) => update({ surveyIds: [...event.target.selectedOptions].map((option) => option.value), collectorId: "" })}>
        {(properties.surveys || []).map((survey) => <option key={survey.id} value={survey.id}>{survey.title}</option>)}
      </SelectField>
      <p className="text-xs text-muted">{t("By default every survey in the team is included. Hold a key to select several.")}</p>
      <SelectField label={t("Collect")} value={filters.collectorId || ""} onChange={(event) => update({ collectorId: event.target.value })}>
        <option value="">{t("All collectors")}</option>
        {(properties.collectors || []).filter((item) => !(filters.surveyIds || []).length || (filters.surveyIds || []).includes(item.surveyId)).map((item) => (
          <option key={item.id} value={item.id}>{item.surveyTitle ? `${item.surveyTitle} · ${item.name}` : item.name}</option>
        ))}
      </SelectField>
      <SelectField label={t("Language")} value={filters.locale || ""} onChange={(event) => update({ locale: event.target.value })}>
        <option value="">{t("All locales")}</option>
        {(properties.locales || []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </SelectField>
      {clauses.length > 1 ? (
        <SelectField label={t("Condition link")} value={filters.op || "and"} onChange={(event) => update({ op: event.target.value })}>
          <option value="and">{t("All conditions")}</option>
          <option value="or">{t("Any condition")}</option>
        </SelectField>
      ) : null}
      {clauses.map((clause, index) => (
        <ClauseRow
          key={`${encodeSource(clause.source)}-${index}`}
          t={t}
          sources={sources}
          clause={clause}
          onChange={(next) => update({ clauses: clauses.map((item, itemIndex) => itemIndex === index ? next : item) })}
          onRemove={() => update({ clauses: clauses.filter((_, itemIndex) => itemIndex !== index) })}
        />
      ))}
      {clauses.length < 8 ? (
        <Button variant="secondary" icon="filter" onClick={() => update({ clauses: [...clauses, { source: { type: "", surveyId: "", id: "", questionId: "" }, operator: "", value: "" }] })}>{t("Add condition")}</Button>
      ) : null}
    </div>
  );
}

function ClauseRow({ t, sources, clause, onChange, onRemove }) {
  const selected = sources.find((item) => item.value === encodeSource(clause.source));
  const operators = selected ? filterOperators({ type: clause.source.type, questionType: selected.questionType }) : [];
  const spec = operators.find((item) => item.id === clause.operator);
  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <SelectField label={t("Data")} value={encodeSource(clause.source)} onChange={(event) => {
        const next = sources.find((item) => item.value === event.target.value);
        const operator = next ? filterOperators({ type: next.source.type, questionType: next.questionType })[0] : null;
        onChange({ source: next?.source || { type: "", surveyId: "", id: "", questionId: "" }, operator: operator?.id || "", value: operator?.value === "options" || operator?.value === "texts" ? [] : "" });
      }}>
        <option value=":">{t("Choose data")}</option>
        {sources.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </SelectField>
      {operators.length ? (
        <SelectField label={t("Condition")} value={clause.operator} onChange={(event) => {
          const next = operators.find((item) => item.id === event.target.value);
          onChange({ ...clause, operator: event.target.value, value: next?.value === "options" || next?.value === "texts" || next?.value === "between" ? [] : "" });
        }}>
          {operators.map((item) => <option key={item.id} value={item.id}>{t(OPERATOR_KEYS[item.id] || item.id)}</option>)}
        </SelectField>
      ) : null}
      {spec?.value === "options" && (selected?.options || []).length ? (
        <SelectField label={t("Value")} multiple size={Math.min(5, Math.max(selected.options.length, 2))} value={Array.isArray(clause.value) ? clause.value : []} onChange={(event) => onChange({ ...clause, value: [...event.target.selectedOptions].map((option) => option.value) })}>
          {selected.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </SelectField>
      ) : null}
      {spec?.value === "options" && !(selected?.options || []).length ? (
        <TextField label={t("IDs separated by commas")} value={Array.isArray(clause.value) ? clause.value.join(", ") : ""} onChange={(event) => onChange({ ...clause, value: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
      ) : null}
      {spec?.value === "text" || spec?.value === "texts" ? (
        <TextField label={spec.value === "texts" ? t("Values separated by commas") : t("Value")} value={Array.isArray(clause.value) ? clause.value.join(", ") : clause.value || ""} onChange={(event) => onChange({ ...clause, value: spec.value === "texts" ? event.target.value.split(",").map((item) => item.trim()).filter(Boolean) : event.target.value })} />
      ) : null}
      {spec?.value === "number" ? (
        <TextField label={t("Number")} type="number" value={clause.value ?? ""} onChange={(event) => onChange({ ...clause, value: event.target.value })} />
      ) : null}
      {spec?.value === "between" ? (
        <div className="grid grid-cols-2 gap-2">
          <TextField label={t("From")} type="number" value={clause.value?.[0] ?? ""} onChange={(event) => onChange({ ...clause, value: [event.target.value, clause.value?.[1] ?? ""] })} />
          <TextField label={t("To")} type="number" value={clause.value?.[1] ?? ""} onChange={(event) => onChange({ ...clause, value: [clause.value?.[0] ?? "", event.target.value] })} />
        </div>
      ) : null}
      <Button variant="ghost" icon="trash" onClick={onRemove}>{t("Remove condition")}</Button>
    </div>
  );
}
