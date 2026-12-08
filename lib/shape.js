import { DEFAULT_LABEL_PARTS, labelPartsOf } from "@/lib/branchList";
import { CHOICE_TYPES, TYPE_IDS, isContentBlock } from "@/lib/labels";
import { translate } from "@/lib/locale";
import { maxDiffPerSet } from "@/lib/maxdiff";
import { defaultTheme, themeColors, themePreset } from "@/lib/theme";
import { blankProbeSettings, normalizeProbeSettings } from "@/lib/probe";
import { blankFileSettings, isFile, normalizeFileSettings } from "@/lib/files";
import { blankRecordingSettings, isRecording, normalizeRecordingSettings } from "@/lib/recording";
import { adaptSurvey } from "@/lib/rules";
import { clampText, hexColor, nid, safeHttpUrl } from "@/lib/text";

const OPERATORS = new Set(["selected", "contains", "equals", "not_empty", "gte", "lte"]);
export const HTML_SOURCE_LIMIT = 100000;
const ACTIONS = new Set(["goto_page", "goto_question", "end"]);

export function blankOption(label) {
  return { id: nid(), label };
}

function surveyWord(locale, en, pl) {
  return locale === "pl" ? pl : en;
}

export function blankQuestion(type = "single", locale = "en") {
  const question = {
    id: nid(),
    type,
    title: "",
    description: "",
    required: false,
    options: [],
    rows: [],
    columns: [],
    settings: {},
    logic: [],
  };
  if (CHOICE_TYPES.has(type)) {
    question.options = [
      blankOption(translate(locale, "Option {n}", { n: 1 })),
      blankOption(translate(locale, "Option {n}", { n: 2 })),
    ];
  }
  if (type === "matrix") {
    question.rows = [
      blankOption(translate(locale, "Row {n}", { n: 1 })),
      blankOption(translate(locale, "Row {n}", { n: 2 })),
    ];
    question.columns = [
      blankOption(surveyWord(locale, "Poor", "Źle")),
      blankOption(surveyWord(locale, "Average", "Średnio")),
      blankOption(surveyWord(locale, "Good", "Dobrze")),
    ];
  }
  if (type === "rating") question.settings = { max: 5 };
  if (type === "branch") question.settings = { geolocation: false, showAll: false };
  if (type === "maxdiff") {
    question.options = Array.from({ length: 6 }, (_, index) => blankOption(translate(locale, "Trait {n}", { n: index + 1 })));
    question.settings = { perSet: 4 };
  }
  if (type === "probe") question.settings = blankProbeSettings();
  if (isRecording(type)) question.settings = blankRecordingSettings();
  if (isFile(type)) question.settings = blankFileSettings();
  if (type === "html") {
    question.title = "HTML";
    question.settings = { html: "", css: "", js: "" };
  }
  if (type === "text") {
    question.title = "";
    question.description = "";
  }
  return question;
}

export function pageName(index, locale = "pl") {
  const number = index + 1;
  return locale === "en" ? `Page ${number}` : `Strona ${number}`;
}

function pageTitleLocale(title) {
  return /^Page \d+$/.test(String(title || "").trim()) ? "en" : "pl";
}

export function blankPage(index = 1, locale = "pl") {
  return {
    id: nid(),
    title: pageName(index - 1, locale),
    description: "",
    questions: [blankQuestion("single", locale)],
  };
}

export function leadParagraph(pages, title, description) {
  const source = Array.isArray(pages) ? pages : [];
  if (!source.length || source[0]?.questions?.[0]?.type === "text") return source;
  const intro = blankQuestion("text");
  intro.title = clampText(title, 500);
  intro.description = clampText(description, 4000);
  return source.map((page, index) => (index === 0 ? { ...page, questions: [intro, ...(page.questions || [])] } : page));
}

export function blankSurvey(locale = "en") {
  const polish = locale === "pl";
  const title = polish ? "Nowa ankieta" : "New survey";
  const intro = blankQuestion("text");
  intro.title = title;
  return {
    title,
    description: "",
    status: "open",
    theme: defaultTheme(locale),
    i18n: { source: polish ? "pl" : "en", locales: [polish ? "pl" : "en"] },
    pages: [
      {
        id: nid(),
        title: pageName(0, polish ? "pl" : "en"),
        description: "",
        questions: [intro],
      },
    ],
  };
}

function cleanList(list, fallbackLabel) {
  const source = Array.isArray(list) ? list : [];
  const used = new Set();
  const items = [];
  for (const item of source.slice(0, 30)) {
    let id = String(item?.id || nid());
    if (used.has(id)) id = nid();
    used.add(id);
    const label = clampText(item?.label, 300) || fallbackLabel;
    items.push({ id, label });
  }
  return items;
}

function operatorsFor(type) {
  if (["single", "dropdown", "multi"].includes(type)) return ["selected"];
  if (["short_text", "long_text", "email", "probe"].includes(type)) return ["contains", "equals", "not_empty"];
  if (["rating", "nps", "number"].includes(type)) return ["gte", "lte", "equals"];
  if (type === "date") return ["equals", "not_empty"];
  if (type === "branch") return ["not_empty"];
  if (isContentBlock(type)) return [];
  return ["not_empty"];
}

export function normalizeTheme(input) {
  const base = defaultTheme();
  const preset = themePreset(input?.preset);
  const colors = themeColors(input, preset);
  return {
    preset,
    primary: hexColor(colors.primary, base.primary),
    background: hexColor(colors.background, base.background),
    text: hexColor(colors.text, base.text),
    card: hexColor(colors.card, base.card),
    logoUrl: safeHttpUrl(input?.logoUrl),
    font: input?.font === "serif" ? "serif" : "sans",
    buttonText: clampText(input?.buttonText, 40) || base.buttonText,
    thankYouTitle: clampText(input?.thankYouTitle, 120) || base.thankYouTitle,
    thankYouText: clampText(input?.thankYouText, 500) || base.thankYouText,
    screenOutTitle: clampText(input?.screenOutTitle, 120) || base.screenOutTitle,
    screenOutText: clampText(input?.screenOutText, 500) || base.screenOutText,
  };
}

function cleanClause(clause) {
  const rawType = clause?.source?.type;
  const type = rawType === "variable" || rawType === "attribute" ? rawType : "question";
  const id = String(clause?.source?.id || "").slice(0, 80);
  if (!id) return null;
  const operator = String(clause?.operator || "").slice(0, 20);
  if (!operator) return null;
  let value = clause?.value;
  if (Array.isArray(value)) {
    value = value.slice(0, 30).map((item) => (typeof item === "number" && Number.isFinite(item) ? item : String(item ?? "").slice(0, 300)));
  } else if (typeof value === "number" && Number.isFinite(value)) {
    value = value;
  } else if (value == null) {
    value = "";
  } else {
    value = String(value).slice(0, 300);
  }
  return {
    id: String(clause?.id || nid()).slice(0, 80),
    source: { type, id },
    operator,
    value,
  };
}

function cleanCondition(input, depth = 0) {
  if (!input || typeof input !== "object" || depth > 2) return null;
  const op = input.op === "or" ? "or" : input.op === "and" ? "and" : "";
  if (!op || !Array.isArray(input.clauses)) return null;
  const clauses = [];
  for (const clause of input.clauses.slice(0, 30)) {
    if (clause?.source) {
      const cleaned = cleanClause(clause);
      if (cleaned) clauses.push(cleaned);
      continue;
    }
    if (depth < 1 && clause?.op) {
      const group = cleanCondition(clause, depth + 1);
      if (group?.clauses?.length) clauses.push(group);
    }
  }
  if (!clauses.length) return null;
  return { op, clauses };
}

function cleanTarget(target) {
  const type = target?.type === "page" || target?.type === "end" || target?.type === "legacy" ? target.type : "";
  if (!type) return null;
  const id = String(target?.id || "").slice(0, 80);
  if (!id) return null;
  return { type, id };
}

const PARAM_KEY = /^[\p{L}\p{N}_.-]+$/u;

export function normalizeVariables(input) {
  if (!Array.isArray(input)) return [];
  const variables = [];
  const ids = new Set();
  for (const item of input.slice(0, 40)) {
    const type = item?.type === "score" || item?.type === "assign" ? item.type : "hidden";
    let id = String(item?.id || nid()).slice(0, 80);
    if (!id || ids.has(id)) id = nid();
    ids.add(id);
    const name = clampText(item?.name, 80);
    if (!name) continue;
    if (type === "hidden") {
      const param = clampText(item?.param, 64);
      if (!param || param.length > 64 || !PARAM_KEY.test(param)) continue;
      variables.push({ id, type, name, param });
      continue;
    }
    if (type === "score") {
      const points = [];
      for (const point of (Array.isArray(item?.points) ? item.points : []).slice(0, 200)) {
        const questionId = String(point?.questionId || "").slice(0, 80);
        const optionId = String(point?.optionId || "").slice(0, 80);
        const value = Number(point?.points);
        if (!questionId || !optionId || !Number.isFinite(value)) continue;
        points.push({ questionId, optionId, points: Math.max(-10000, Math.min(10000, value)) });
      }
      variables.push({ id, type, name, points });
      continue;
    }
    const cases = [];
    for (const entry of (Array.isArray(item?.cases) ? item.cases : []).slice(0, 24)) {
      const when = cleanCondition(entry?.when);
      if (!when) continue;
      cases.push({ id: String(entry?.id || nid()).slice(0, 80), when, value: clampText(entry?.value, 200) });
    }
    const variable = { id, type, name, cases };
    const fallback = clampText(item?.fallback, 200);
    if (fallback) variable.fallback = fallback;
    variables.push(variable);
  }
  return variables;
}

function cleanJumps(list) {
  if (!Array.isArray(list)) return [];
  const jumps = [];
  for (const jump of list.slice(0, 24)) {
    const target = cleanTarget(jump?.target);
    const when = cleanCondition(jump?.when);
    if (!target || !when) continue;
    const next = { id: String(jump?.id || nid()).slice(0, 80), when, target };
    if (jump?.legacyNote) next.legacyNote = String(jump.legacyNote).slice(0, 300);
    jumps.push(next);
  }
  return jumps;
}

export function normalizePages(input) {
  const source = Array.isArray(input) ? input.slice(0, 50) : [];
  if (!source.length) return { ok: false, error: translate("en", "The survey needs at least one page.") };

  const pages = [];
  const pageIds = new Set();
  const questionIds = new Set();

  for (const [pageIndex, page] of source.entries()) {
    const pageLocale = pageTitleLocale(page?.title);
    let pageId = String(page?.id || nid());
    if (pageIds.has(pageId)) pageId = nid();
    pageIds.add(pageId);
    const questions = [];
    const rawQuestions = Array.isArray(page?.questions) ? page.questions.slice(0, 40) : [];
    for (const raw of rawQuestions) {
      const type = TYPE_IDS.has(raw?.type) ? raw.type : "short_text";
      let id = String(raw?.id || nid());
      if (questionIds.has(id)) id = nid();
      questionIds.add(id);
      const settings = {};
      if (type === "rating") {
        const max = Math.min(10, Math.max(3, Number(raw?.settings?.max) || 5));
        settings.max = max;
      }
      if (type === "number") {
        const min = raw?.settings?.min;
        const max = raw?.settings?.max;
        if (min !== "" && min != null && !Number.isNaN(Number(min))) settings.min = Number(min);
        if (max !== "" && max != null && !Number.isNaN(Number(max))) settings.max = Number(max);
        if (settings.min != null && settings.max != null && settings.min > settings.max) {
          const swap = settings.min;
          settings.min = settings.max;
          settings.max = swap;
        }
      }
      if ((type === "short_text" || type === "long_text") && raw?.settings?.stripPii) settings.stripPii = true;
      if (type === "maxdiff") settings.perSet = Number(raw?.settings?.perSet);
      if (type === "branch") {
        settings.geolocation = Boolean(raw?.settings?.geolocation);
        settings.showAll = Boolean(raw?.settings?.showAll);
        if (Array.isArray(raw?.settings?.labelParts)) {
          const parts = labelPartsOf({ labelParts: raw.settings.labelParts });
          const isDefault = parts.length === DEFAULT_LABEL_PARTS.length && parts.every((id, index) => id === DEFAULT_LABEL_PARTS[index]);
          if (!isDefault) settings.labelParts = parts;
        }
      }
      if (type === "probe") Object.assign(settings, normalizeProbeSettings(raw?.settings));
      if (isRecording(type)) Object.assign(settings, normalizeRecordingSettings(raw?.settings));
      if (isFile(type)) Object.assign(settings, normalizeFileSettings(raw?.settings));
      if (type === "html") {
        settings.html = String(raw?.settings?.html ?? "").slice(0, HTML_SOURCE_LIMIT);
        settings.css = String(raw?.settings?.css ?? "").slice(0, HTML_SOURCE_LIMIT);
        settings.js = String(raw?.settings?.js ?? "").slice(0, HTML_SOURCE_LIMIT);
      }
      questions.push({
        id,
        type,
        title: clampText(raw?.title, 500),
        description: clampText(raw?.description, type === "text" ? 4000 : 1000),
        required: isContentBlock(type) ? false : Boolean(raw?.required),
        options: CHOICE_TYPES.has(type) || type === "maxdiff" ? cleanList(raw?.options, type === "maxdiff" ? translate(pageLocale, "Trait") : translate(pageLocale, "Option")) : [],
        rows: type === "matrix" ? cleanList(raw?.rows, translate(pageLocale, "Row")) : [],
        columns: type === "matrix" ? cleanList(raw?.columns, translate(pageLocale, "Column")) : [],
        settings,
        logic: Array.isArray(raw?.logic) ? raw.logic.slice(0, 12) : [],
      });
      const displayCondition = cleanCondition(raw?.displayCondition);
      if (displayCondition) questions[questions.length - 1].displayCondition = displayCondition;
    }
    if (!questions.length) questions.push(blankQuestion("short_text", pageLocale));
    for (const question of questions) {
      if (CHOICE_TYPES.has(question.type) && question.options.length < 2) {
        while (question.options.length < 2) {
          question.options.push(blankOption(translate(pageLocale, "Option {n}", { n: question.options.length + 1 })));
        }
      }
      if (question.type === "matrix") {
        if (!question.rows.length) {
          question.rows = [
            blankOption(translate(pageLocale, "Row {n}", { n: 1 })),
            blankOption(translate(pageLocale, "Row {n}", { n: 2 })),
          ];
        }
        if (question.columns.length < 2) {
          question.columns = [
            blankOption(surveyWord(pageLocale, "Poor", "Źle")),
            blankOption(surveyWord(pageLocale, "Average", "Średnio")),
            blankOption(surveyWord(pageLocale, "Good", "Dobrze")),
          ];
        }
      }
      if (question.type === "maxdiff") {
        const target = question.options.length ? Math.max(3, question.options.length) : 6;
        while (question.options.length < target) {
          question.options.push(blankOption(translate(pageLocale, "Trait {n}", { n: question.options.length + 1 })));
        }
        question.settings = { perSet: maxDiffPerSet(question.options.length, question.settings?.perSet) };
      }
    }
    const pageCondition = cleanCondition(page?.displayCondition);
    const jumps = cleanJumps(page?.jumps);
    pages.push({
      id: pageId,
      title: pageName(pageIndex, pageTitleLocale(page?.title)),
      description: clampText(page?.description, 1000),
      questions,
      ...(pageCondition ? { displayCondition: pageCondition } : {}),
      ...(jumps.length ? { jumps } : {}),
    });
  }

  const knownQuestions = new Set(pages.flatMap((page) => page.questions.map((question) => question.id)));
  for (const page of pages) {
    for (const question of page.questions) {
      const allowed = new Set(operatorsFor(question.type));
      const optionIds = new Set((question.options || []).map((option) => option.id));
      question.logic = question.logic
        .map((rule) => ({
          id: String(rule?.id || nid()),
          operator: allowed.has(rule?.operator) ? rule.operator : "",
          value: rule?.value == null ? "" : String(rule.value).slice(0, 300),
          action: ACTIONS.has(rule?.action) ? rule.action : "",
          targetId: String(rule?.targetId || ""),
        }))
        .filter((rule) => {
          if (!rule.operator || !OPERATORS.has(rule.operator) || !rule.action) return false;
          if (rule.operator !== "not_empty" && !String(rule.value || "").trim()) return false;
          if (rule.operator === "selected" && !optionIds.has(rule.value)) return false;
          if (rule.action === "goto_page" && !pageIds.has(rule.targetId)) return false;
          if (rule.action === "goto_question" && !knownQuestions.has(rule.targetId)) return false;
          return true;
        });
    }
  }

  const adapted = adaptSurvey({ pages });
  for (const page of adapted.pages) {
    for (const question of page.questions || []) {
      if (!question.logic?.length) delete question.logic;
    }
  }
  return { ok: true, pages: adapted.pages };
}

export function normalizeSurvey(input) {
  const pages = normalizePages(input?.pages);
  if (!pages.ok) return pages;
  const status = input?.status === "open" ? "open" : "closed";
  const locale = input?.i18n?.source === "pl" ? "pl" : "en";
  const title = clampText(input?.title, 200) || translate(locale, "New survey");
  const description = clampText(input?.description, 4000);
  return {
    ok: true,
    survey: {
      title,
      description,
      status,
      theme: normalizeTheme(input?.theme),
      pages: leadParagraph(pages.pages, title, description),
    },
  };
}
