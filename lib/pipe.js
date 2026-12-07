import { isContentBlock } from "@/lib/labels";
import { translate } from "@/lib/locale";
import { formatAnswer } from "@/lib/logic";
import { questionsInOrder } from "@/lib/questionOrder";
import { probeSample } from "@/lib/probe";
import { escapeHtml } from "@/lib/text";

const TOKEN_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
const REF_RE = /^(q|v):([A-Za-z0-9_-]{1,80})$/;

export function contactToken(match, key, source, { html = false } = {}) {
  const name = String(key || "").trim();
  if (/^(q|v):/.test(name)) return match;
  if (!source || !Object.prototype.hasOwnProperty.call(source, name)) return "";
  const text = String(source[name] ?? "");
  return html ? escapeHtml(text) : text;
}

function clip(text, max = 60) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function filled(value) {
  if (value == null) return false;
  if (typeof value === "number") return Number.isFinite(value);
  return String(value) !== "";
}

export function answerValue(question, value) {
  if (!filled(value)) return "";
  if (question?.type === "probe") return probeSample(value);
  return formatAnswer(question, value);
}

function questionMark(entry, locale = "en") {
  if (!entry) return translate(locale, "[question]");
  if (entry.number) return `[Q${entry.number}]`;
  return `[${clip(entry.question?.title, 40) || translate(locale, "Question")}]`;
}

function variableMark(variable, locale = "en") {
  return `[${clip(variable?.name, 40) || translate(locale, "Variable")}]`;
}

function indexSurvey(survey) {
  const order = questionsInOrder(survey);
  return {
    order,
    questions: new Map(order.map((entry) => [entry.question.id, entry])),
    variables: new Map((survey?.variables || []).filter((item) => item?.id).map((item) => [item.id, item])),
  };
}

function buildContext(survey, { answers = {}, variables = {} } = {}) {
  return { ...indexSurvey(survey), answers, variableValues: variables || {} };
}

function lookup(ctx, kind, id) {
  if (kind === "q") {
    const entry = ctx.questions.get(id);
    const value = entry && Object.prototype.hasOwnProperty.call(ctx.answers || {}, id) ? answerValue(entry.question, ctx.answers[id]) : "";
    return { value, mark: questionMark(entry) };
  }
  const variable = ctx.variables.get(id);
  const raw = ctx.variableValues?.[id];
  return { value: filled(raw) ? String(raw) : "", mark: variableMark(variable) };
}

export function pipeText(text, ctx, { html = false, preview = false, seen = new Set() } = {}) {
  const source = String(text ?? "");
  if (!source.includes("{{")) return source;
  const next = source.replace(TOKEN_RE, (match, raw) => {
    const key = String(raw || "").trim();
    const ref = REF_RE.exec(key);
    if (!ref) {
      if (!preview) return match;
      const blank = `[${key}]`;
      return html ? escapeHtml(blank) : blank;
    }
    const token = `${ref[1]}:${ref[2]}`;
    if (seen.has(token)) return "";
    const nextSeen = new Set(seen);
    nextSeen.add(token);
    const found = lookup(ctx, ref[1], ref[2]);
    const rendered = filled(found.value) ? pipeText(found.value, ctx, { preview, seen: nextSeen }) : preview ? found.mark : "";
    return html ? escapeHtml(rendered) : rendered;
  });
  return next === source ? source : next;
}

function mapLabels(list, fill) {
  if (!Array.isArray(list)) return list;
  return list.map((item) => {
    const label = fill(item?.label);
    return label === item?.label ? item : { ...item, label };
  });
}

function pipeSettings(settings, fill) {
  if (!settings || typeof settings.html !== "string") return settings;
  const html = fill(settings.html, true);
  return html === settings.html ? settings : { ...settings, html };
}

export function pipeSurvey(survey, options = {}) {
  const ctx = buildContext(options.catalog || survey, options);
  const preview = Boolean(options.preview);
  const fill = (value, html = false) => pipeText(value, ctx, { html, preview });
  const theme = survey?.theme;
  return {
    ...survey,
    title: fill(survey?.title),
    description: fill(survey?.description),
    pages: (survey?.pages || []).map((page) => ({
      ...page,
      title: fill(page.title),
      description: fill(page.description),
      questions: (page.questions || []).map((question) => ({
        ...question,
        title: fill(question.title),
        description: fill(question.description),
        options: mapLabels(question.options, fill),
        rows: mapLabels(question.rows, fill),
        columns: mapLabels(question.columns, fill),
        settings: pipeSettings(question.settings, fill),
      })),
    })),
    theme: theme
      ? {
          ...theme,
          thankYouTitle: fill(theme.thankYouTitle),
          thankYouText: fill(theme.thankYouText),
          screenOutTitle: fill(theme.screenOutTitle),
          screenOutText: fill(theme.screenOutText),
        }
      : theme,
  };
}

export function labelTokens(text, survey) {
  const index = indexSurvey(survey);
  const source = String(text ?? "");
  if (!source.includes("{{")) return source;
  return source.replace(TOKEN_RE, (match, raw) => {
    const ref = REF_RE.exec(String(raw || "").trim());
    if (!ref) return match;
    if (ref[1] === "q") return questionMark(index.questions.get(ref[2]));
    return variableMark(index.variables.get(ref[2]));
  });
}

export function tokenHint(text, survey) {
  if (!survey) return "";
  const next = labelTokens(text, survey);
  return next === String(text ?? "") ? "" : next;
}

function earlierQuestion(entry, { scope, pageIndex, questionIndex }) {
  if (scope === "survey" || scope === "mail") return true;
  if (scope === "page") return pageIndex < 0 || entry.pageIndex < pageIndex;
  return entry.pageIndex < pageIndex || (entry.pageIndex === pageIndex && entry.questionIndex < questionIndex);
}

export function variableChoices(survey, { questionId = "", pageId = "", scope = "question", attributeKeys = [], mail = false, locale = "en" } = {}) {
  const order = questionsInOrder(survey);
  const current = questionId ? order.find((entry) => entry.question.id === questionId) : null;
  const pageIndex = (survey?.pages || []).findIndex((page) => page.id === pageId);
  const place = {
    scope: mail ? "mail" : scope,
    pageIndex: current ? current.pageIndex : pageIndex,
    questionIndex: current ? current.questionIndex : -1,
  };
  const answers = mail
    ? []
    : order
        .filter((entry) => entry.question?.id && !isContentBlock(entry.question.type) && earlierQuestion(entry, place))
        .map((entry) => ({
          token: `{{q:${entry.question.id}}}`,
          label: entry.number ? `Q${entry.number}. ${clip(labelTokens(entry.question.title, survey)) || translate(locale, "Question")}` : clip(labelTokens(entry.question.title, survey)) || translate(locale, "Question"),
        }));
  const defined = mail ? [] : (survey?.variables || []).filter((item) => item?.id && item?.name);
  const hidden = defined
    .filter((item) => item.type !== "score" && item.type !== "assign")
    .map((item) => ({ token: `{{v:${item.id}}}`, label: item.param ? `${clip(item.name)} · ${item.param}` : clip(item.name) }));
  const scores = defined.filter((item) => item.type === "score").map((item) => ({ token: `{{v:${item.id}}}`, label: clip(item.name) }));
  const assigned = defined.filter((item) => item.type === "assign").map((item) => ({ token: `{{v:${item.id}}}`, label: clip(item.name) }));
  const contacts = (attributeKeys || []).filter(Boolean).map((key) => ({ token: `{{${key}}}`, label: key }));
  const mailing = mail
    ? [
        { token: "{{ankieta}}", label: translate(locale, "Survey title") },
        { token: "{{link}}", label: translate(locale, "Link") },
      ]
    : [];
  return [
    { id: "answers", label: translate(locale, "Answers"), items: answers },
    { id: "url", label: translate(locale, "URL parameters"), items: hidden },
    { id: "score", label: translate(locale, "Score"), items: scores },
    { id: "assign", label: translate(locale, "Assignment"), items: assigned },
    { id: "contacts", label: translate(locale, "Contacts"), items: contacts },
    { id: "mail", label: translate(locale, "Mailing"), items: mailing },
  ].filter((group) => group.items.length);
}

function laterThan(entry, place) {
  if (place.scope === "survey") return false;
  if (place.scope === "page") return entry.pageIndex >= place.pageIndex;
  return entry.pageIndex > place.pageIndex || (entry.pageIndex === place.pageIndex && entry.questionIndex >= place.questionIndex);
}

function scanText(text, place, index, issues, seen, locale) {
  const source = String(text || "");
  if (!source.includes("{{")) return;
  for (const match of source.matchAll(TOKEN_RE)) {
    const ref = REF_RE.exec(String(match[1] || "").trim());
    if (!ref) continue;
    const id = ref[2];
    const key = `${place.questionId}:${place.pageId}:${ref[1]}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ref[1] === "q") {
      const entry = index.questions.get(id);
      if (!entry) {
        issues.push({ ...place, severity: "error", code: "missing", message: translate(locale, "{label} refers to a deleted question.", { label: place.label }) });
        continue;
      }
      if (laterThan(entry, place)) {
        issues.push({ ...place, severity: "error", code: "forward", message: translate(locale, "{label} inserts a later or the same question.", { label: place.label }) });
      }
      continue;
    }
    if (!index.variables.has(id)) {
      issues.push({ ...place, severity: "error", code: "missing", message: translate(locale, "{label} refers to a deleted variable.", { label: place.label }) });
    }
  }
}

function issuePlace(place) {
  return {
    severity: place.severity,
    code: place.code,
    message: place.message,
    pageId: place.pageId || "",
    questionId: place.questionId || "",
    ruleId: place.ruleId || "",
  };
}

export function pipeIssues(survey, locale = "en") {
  const index = indexSurvey(survey);
  const found = [];
  const seen = new Set();
  const pages = survey?.pages || [];
  const L = (key) => translate(locale, key);
  scanText(survey?.title, { scope: "survey", label: L("Survey title"), pageIndex: -1, questionIndex: -1, ruleId: "survey:title" }, index, found, seen, locale);
  scanText(survey?.description, { scope: "survey", label: L("Survey description"), pageIndex: -1, questionIndex: -1, ruleId: "survey:description" }, index, found, seen, locale);
  const theme = survey?.theme || {};
  scanText(theme.thankYouTitle, { scope: "survey", label: L("Thank-you title"), pageIndex: -1, questionIndex: -1, ruleId: "theme:thanks" }, index, found, seen, locale);
  scanText(theme.thankYouText, { scope: "survey", label: L("Thank-you text"), pageIndex: -1, questionIndex: -1, ruleId: "theme:thanks" }, index, found, seen, locale);
  scanText(theme.screenOutTitle, { scope: "survey", label: L("Screen-out title"), pageIndex: -1, questionIndex: -1, ruleId: "theme:screenout" }, index, found, seen, locale);
  scanText(theme.screenOutText, { scope: "survey", label: L("Screen-out text"), pageIndex: -1, questionIndex: -1, ruleId: "theme:screenout" }, index, found, seen, locale);
  pages.forEach((page, pageIndex) => {
    scanText(page?.description, { scope: "page", label: L("Page description"), pageId: page?.id || "", pageIndex, questionIndex: -1, ruleId: `${page?.id || "page"}:description` }, index, found, seen, locale);
    (page?.questions || []).forEach((question, questionIndex) => {
      const base = {
        scope: "question",
        pageId: page?.id || "",
        questionId: question?.id || "",
        pageIndex,
        questionIndex,
        ruleId: `${question?.id || "question"}:pipe`,
      };
      const titleLabel = question?.type === "text" ? L("Title") : L("Question text");
      const descriptionLabel = question?.type === "text" ? L("Description") : L("Subtitle");
      scanText(question?.title, { ...base, label: titleLabel }, index, found, seen, locale);
      scanText(question?.description, { ...base, label: descriptionLabel }, index, found, seen, locale);
      for (const option of question?.options || []) scanText(option?.label, { ...base, label: L("Option") }, index, found, seen, locale);
      for (const row of question?.rows || []) scanText(row?.label, { ...base, label: L("Row") }, index, found, seen, locale);
      for (const column of question?.columns || []) scanText(column?.label, { ...base, label: L("Column") }, index, found, seen, locale);
      if (question?.type === "html") scanText(question?.settings?.html, { ...base, label: "HTML" }, index, found, seen, locale);
    });
  });
  return found.map(issuePlace);
}
