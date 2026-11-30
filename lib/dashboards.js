import mongoose from "mongoose";
import { listAttributeKeys } from "@/lib/contacts";
import { connectDb } from "@/lib/db";
import {
  DASHBOARD_LIMIT,
  RESPONSE_LIMIT,
  WIDGET_LIMIT,
  normalizeRange,
  normalizeWidget,
  presentRange,
  resolveRange,
  runDashboardQuery,
  widgetSize,
} from "@/lib/dashboardQuery";
import { languageName } from "@/lib/i18n";
import { isContentBlock, typeLabel } from "@/lib/labels";
import { listQuestions } from "@/lib/logic";
import { labelTokens } from "@/lib/pipe";
import { normalizeProbeSettings } from "@/lib/probe";
import { isRecording, normalizeRecordingSettings } from "@/lib/recording";
import { clampText } from "@/lib/text";
import { applyTopicLists, teamTopicLists } from "@/lib/topicLists";
import { BranchImport, Collector, Dashboard, Survey, SurveyResponse, Team } from "@/models";
import { deleteNodeGrants } from "@/lib/library";

const BRANCH_FIELDS = [
  { id: "name", label: "Nazwa" },
  { id: "city", label: "Miasto" },
  { id: "street", label: "Ulica" },
  { id: "postalCode", label: "Kod pocztowy" },
];

const DISTRIBUTION = new Set(["single", "dropdown", "multi", "rating", "number"]);
const BREAKDOWN = new Set(["single", "dropdown", "multi", "rating", "number", "nps", "branch"]);

function topicsOf(question) {
  const settings = question.type === "probe" ? normalizeProbeSettings(question.settings) : isRecording(question.type) ? normalizeRecordingSettings(question.settings) : null;
  if (!settings?.topicsEnabled) return [];
  return (Array.isArray(question.settings?.topics) ? question.settings.topics : [])
    .map((topic) => ({ id: String(topic?.id || ""), name: clampText(topic?.name, 80) }))
    .filter((topic) => topic.id && topic.name);
}

function localesOf(survey) {
  const codes = new Set();
  const source = String(survey?.i18n?.source || "").toLowerCase();
  if (source) codes.add(source);
  for (const item of survey?.i18n?.locales || []) {
    const code = String(typeof item === "string" ? item : item?.code || "").toLowerCase();
    if (code) codes.add(code);
  }
  if (!codes.size) codes.add("pl");
  return [...codes];
}

function branchFieldsOf(doc) {
  const fields = BRANCH_FIELDS.map((field) => ({ ...field }));
  const mapped = new Set(Object.values(doc?.mapping || {}).filter((value) => typeof value === "string" && value));
  for (const header of doc?.headers || []) {
    const label = clampText(header, 120);
    if (!label || mapped.has(label) || fields.some((field) => field.id === label)) continue;
    fields.push({ id: label, label });
  }
  return fields;
}

function presentSurvey(doc, lists) {
  const applied = applyTopicLists({ pages: doc.pages || [], variables: doc.variables || [] }, lists);
  const view = { title: doc.title, pages: applied.pages, variables: doc.variables || [] };
  const questions = listQuestions(view)
    .filter((question) => question?.id && !isContentBlock(question.type))
    .map((question) => ({
      id: String(question.id),
      type: question.type,
      title: labelTokens(question.title, view) || typeLabel(question.type),
      options: (question.options || []).map((option) => ({
        id: String(option.id),
        label: labelTokens(option.label, view) || String(option.id),
      })),
      topics: topicsOf(question),
      settings: {
        max: question.settings?.max,
      },
    }));
  return {
    id: String(doc._id),
    title: doc.title || "Ankieta",
    questions,
    locales: localesOf(doc),
    variables: Array.isArray(doc.variables) ? doc.variables : [],
  };
}

async function teamBundle(teamId) {
  await connectDb();
  const [surveyDocs, collectors, attributes, lists, team] = await Promise.all([
    Survey.find({ teamId }).select("title pages variables i18n").lean(),
    Collector.find({ teamId }).select("name surveyId").sort({ createdAt: 1 }).lean(),
    listAttributeKeys(teamId),
    teamTopicLists(teamId),
    Team.findById(teamId).select("activeBranchImportId").lean(),
  ]);
  let branchImport = null;
  if (team?.activeBranchImportId && mongoose.isValidObjectId(team.activeBranchImportId)) {
    branchImport = await BranchImport.findOne({ _id: team.activeBranchImportId, teamId }).select("rows headers mapping").lean();
  }
  const surveys = surveyDocs.map((doc) => presentSurvey(doc, lists));
  const branchFields = branchFieldsOf(branchImport);
  const branches = (branchImport?.rows || []).map((row) => ({
    id: String(row?.id || ""),
    name: String(row?.name || ""),
    city: String(row?.city || ""),
    street: String(row?.street || ""),
    postalCode: String(row?.postalCode || ""),
    label: String(row?.label || row?.name || ""),
    cells: row?.cells && typeof row.cells === "object" ? row.cells : {},
  })).filter((row) => row.id);
  const params = [];
  for (const survey of surveys) {
    for (const variable of survey.variables || []) {
      if (variable?.type !== "hidden" || !variable.param) continue;
      const id = String(variable.param);
      const current = params.find((item) => item.id === id);
      const owner = { id: survey.id, title: survey.title };
      if (current) current.surveys.push(owner);
      else params.push({ id, label: variable.name || id, surveys: [owner] });
    }
  }
  const localeIds = [...new Set(surveys.flatMap((survey) => survey.locales))];
  const questions = surveys.flatMap((survey) => survey.questions.map((question) => ({
    ...question,
    surveyId: survey.id,
    surveyTitle: survey.title,
    typeLabel: typeLabel(question.type),
    distribution: DISTRIBUTION.has(question.type),
    nps: question.type === "nps",
    sentiment: question.topics.length > 0,
    breakdown: BREAKDOWN.has(question.type),
  })));
  const collectorItems = collectors.map((item) => ({
    id: String(item._id),
    surveyId: String(item.surveyId),
    name: item.name || "Zbieranie",
  }));
  const catalog = {
    surveys: surveys.map((survey) => ({ id: survey.id, title: survey.title })),
    questions,
    params: params.map((item) => ({ id: item.id })),
    attributes: attributes.map((id) => ({ id })),
    branchFields,
    collectors: collectorItems,
  };
  return {
    catalog,
    engine: {
      surveys: surveys.map((survey) => ({ id: survey.id, title: survey.title, questions: survey.questions })),
      collectors: collectorItems,
      branches,
      locales: localeIds.map((id) => ({ id, label: languageName(id) || id })),
    },
    properties: {
      surveys: surveys.map((survey) => ({ id: survey.id, title: survey.title })),
      collectors: collectorItems.map((item) => ({ ...item, surveyTitle: surveys.find((survey) => survey.id === item.surveyId)?.title || "" })),
      locales: localeIds.map((id) => ({ id, label: languageName(id) || id })),
      params,
      attributes: attributes.map((id) => ({ id, label: id })),
      branchFields,
      branchQuestions: questions.filter((question) => question.type === "branch").map((question) => ({
        id: question.id,
        surveyId: question.surveyId,
        surveyTitle: question.surveyTitle,
        title: question.title,
      })),
      questions,
    },
  };
}

export function collectSurveyIds(widgets) {
  const ids = [];
  const seen = new Set();
  const add = (value) => {
    const id = String(value || "");
    if (!id || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  };
  for (const widget of Array.isArray(widgets) ? widgets : []) {
    const query = widget?.query && typeof widget.query === "object" ? widget.query : {};
    add(query.measure?.surveyId);
    add(query.breakdown?.surveyId);
    for (const id of query.filters?.surveyIds || []) add(id);
    for (const clause of query.filters?.clauses || []) add(clause?.source?.surveyId);
  }
  return ids;
}

export function filterDashboardProperties(properties, allowed) {
  const keep = (surveyId) => allowed.has(String(surveyId));
  const surveys = (properties.surveys || []).filter((survey) => keep(survey.id));
  return {
    ...properties,
    surveys,
    collectors: (properties.collectors || []).filter((item) => keep(item.surveyId)),
    questions: (properties.questions || []).filter((question) => keep(question.surveyId)),
    branchQuestions: (properties.branchQuestions || []).filter((question) => keep(question.surveyId)),
    params: (properties.params || [])
      .map((item) => ({ ...item, surveys: (item.surveys || []).filter((survey) => keep(survey.id)) }))
      .filter((item) => item.surveys.length),
  };
}

function narrowBundle(bundle, allowed) {
  if (!allowed) return bundle;
  const keep = (surveyId) => allowed.has(String(surveyId));
  return {
    ...bundle,
    catalog: {
      ...bundle.catalog,
      surveys: bundle.catalog.surveys.filter((survey) => keep(survey.id)),
      questions: bundle.catalog.questions.filter((question) => keep(question.surveyId)),
      collectors: bundle.catalog.collectors.filter((item) => keep(item.surveyId)),
    },
    engine: {
      ...bundle.engine,
      surveys: bundle.engine.surveys.filter((survey) => keep(survey.id)),
      collectors: bundle.engine.collectors.filter((item) => keep(item.surveyId)),
    },
    properties: filterDashboardProperties(bundle.properties, allowed),
  };
}

function labelsFor(query, bundle) {
  const measure = query?.measure || {};
  const breakdown = query?.breakdown || {};
  const question = (bundle.catalog.questions || []).find((item) => item.surveyId === measure.surveyId && item.id === measure.questionId);
  let by = "";
  if (breakdown.kind === "branch") by = (bundle.properties.branchFields.find((item) => item.id === breakdown.key)?.label || "placówki").toLowerCase();
  else if (breakdown.kind === "param") by = bundle.properties.params.find((item) => item.id === breakdown.key)?.label || breakdown.key || "pola ukrytego";
  else if (breakdown.kind === "attribute") by = bundle.properties.attributes.find((item) => item.id === breakdown.key)?.label || breakdown.key || "atrybutu";
  else if (breakdown.kind === "question") {
    by = bundle.catalog.questions.find((item) => item.surveyId === breakdown.surveyId && item.id === breakdown.questionId)?.title || "pytania";
  } else if (breakdown.kind === "time") by = "czasu";
  else if (breakdown.kind === "survey") by = "ankiety";
  else if (breakdown.kind === "collector") by = "zbierania";
  else if (breakdown.kind === "locale") by = "języka";
  else if (breakdown.kind === "topic") by = "tematu";
  return { question: question?.title || "", breakdown: by };
}

function normalizeList(widgets, bundle) {
  if (!Array.isArray(widgets)) return { error: "Kafelki muszą być listą" };
  if (widgets.length > WIDGET_LIMIT) return { error: `Dashboard może mieć najwyżej ${WIDGET_LIMIT} kafelki` };
  const list = [];
  const used = new Set();
  for (const item of widgets) {
    const normalized = normalizeWidget(item, bundle.catalog, labelsFor(item?.query, bundle));
    if (normalized.error) return normalized;
    let id = normalized.widget.id;
    if (used.has(id)) {
      const again = normalizeWidget({ ...item, id: "" }, bundle.catalog, labelsFor(item?.query, bundle));
      if (again.error) return again;
      id = again.widget.id;
    }
    used.add(id);
    list.push({ ...normalized.widget, id });
  }
  return { widgets: list };
}

function presentDashboard(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description || "",
    range: doc.range || { preset: "30d", from: "", to: "" },
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

async function loadWindow(teamId, from, to) {
  const query = { teamId };
  if (from || to) {
    query.completedAt = {};
    if (from) query.completedAt.$gte = from;
    if (to) query.completedAt.$lte = to;
  }
  const rows = await SurveyResponse.find(query)
    .sort({ completedAt: -1 })
    .limit(RESPONSE_LIMIT + 1)
    .select("surveyId collectorId locale completedAt durationMs params attributes answers")
    .lean();
  const truncated = rows.length > RESPONSE_LIMIT;
  return {
    truncated,
    rows: (truncated ? rows.slice(0, RESPONSE_LIMIT) : rows).map((row) => ({
      surveyId: String(row.surveyId),
      collectorId: String(row.collectorId || ""),
      locale: row.locale || "",
      completedAt: row.completedAt,
      durationMs: Number(row.durationMs) || 0,
      params: row.params && typeof row.params === "object" && !Array.isArray(row.params) ? row.params : {},
      attributes: row.attributes && typeof row.attributes === "object" && !Array.isArray(row.attributes) ? row.attributes : {},
      answers: Array.isArray(row.answers) ? row.answers : [],
    })),
  };
}

function blankResult(truncated, warning) {
  return {
    empty: true,
    truncated,
    warning,
    breakdown: "none",
    measure: "count",
    unit: "count",
    caption: "",
    multi: false,
    total: null,
    previous: null,
    sparkline: [],
    items: [],
    stacked: null,
    nps: null,
  };
}

async function evaluate(teamId, rangeInput, widgets, allowed) {
  const normalized = normalizeRange(rangeInput || { preset: "30d" });
  if (normalized.error) return normalized;
  const resolved = resolveRange(normalized.range);
  const bundle = narrowBundle(await teamBundle(teamId), allowed);
  const [currentWindow, previousWindow] = await Promise.all([
    loadWindow(teamId, resolved.from, resolved.to),
    resolved.previousFrom ? loadWindow(teamId, resolved.previousFrom, resolved.previousTo) : Promise.resolve({ rows: [], truncated: false }),
  ]);
  const current = allowed ? { ...currentWindow, rows: currentWindow.rows.filter((row) => allowed.has(row.surveyId)) } : currentWindow;
  const previous = allowed ? { ...previousWindow, rows: previousWindow.rows.filter((row) => allowed.has(row.surveyId)) } : previousWindow;
  const truncated = current.truncated || previous.truncated;
  const list = (Array.isArray(widgets) ? widgets : []).slice(0, WIDGET_LIMIT);
  const evaluated = list.map((widget) => {
    const ready = normalizeWidget(widget, bundle.catalog, labelsFor(widget?.query, bundle));
    if (ready.error) {
      return {
        id: String(widget?.id || ""),
        title: clampText(widget?.title, 120) || "Wykres",
        size: widgetSize(widget?.viz) || "md",
        viz: "kpi",
        query: widget?.query || null,
        result: blankResult(truncated, ready.error),
      };
    }
    return {
      ...ready.widget,
      result: runDashboardQuery({
        responses: current.rows,
        previous: previous.rows,
        query: ready.widget.query,
        context: bundle.engine,
        range: resolved,
        truncated,
      }),
    };
  });
  return {
    range: presentRange(normalized.range, resolved),
    truncated,
    limit: RESPONSE_LIMIT,
    widgets: evaluated,
  };
}

export async function listDashboards(teamId) {
  await connectDb();
  const docs = await Dashboard.find({ teamId }).sort({ updatedAt: -1 }).select("name description widgets updatedAt").lean();
  return {
    items: docs.map((doc) => ({
      id: String(doc._id),
      name: doc.name,
      description: doc.description || "",
      widgets: Array.isArray(doc.widgets) ? doc.widgets.length : 0,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    })),
  };
}

export async function createDashboard(teamId, userId, input = {}) {
  await connectDb();
  const name = clampText(input.name, 120);
  if (!name) return { error: "Podaj nazwę" };
  const count = await Dashboard.countDocuments({ teamId });
  if (count >= DASHBOARD_LIMIT) return { error: `Zespół może mieć najwyżej ${DASHBOARD_LIMIT} dashboardów` };
  const range = normalizeRange(input.range || { preset: "30d" });
  if (range.error) return range;
  let widgets = [];
  if (Array.isArray(input.widgets) && input.widgets.length) {
    const bundle = await teamBundle(teamId);
    const normalized = normalizeList(input.widgets, bundle);
    if (normalized.error) return normalized;
    widgets = normalized.widgets;
  }
  const doc = await Dashboard.create({
    teamId,
    name,
    description: clampText(input.description, 400),
    createdBy: userId || null,
    folderId: input.folderId || null,
    position: Number.isInteger(input.position) ? input.position : 0,
    range: range.range,
    widgets,
  });
  return { dashboard: presentDashboard(doc) };
}

export async function getDashboard(teamId, id) {
  await connectDb();
  if (!mongoose.isValidObjectId(id)) return { error: "Nie znaleziono dashboardu", status: 404 };
  const doc = await Dashboard.findOne({ _id: id, teamId }).lean();
  if (!doc) return { error: "Nie znaleziono dashboardu", status: 404 };
  const evaluated = await evaluate(teamId, doc.range, doc.widgets || []);
  if (evaluated.error) return evaluated;
  return { dashboard: presentDashboard(doc), ...evaluated };
}

export async function updateDashboard(teamId, id, input = {}, options = {}) {
  await connectDb();
  if (!mongoose.isValidObjectId(id)) return { error: "Nie znaleziono dashboardu", status: 404 };
  const doc = await Dashboard.findOne({ _id: id, teamId });
  if (!doc) return { error: "Nie znaleziono dashboardu", status: 404 };
  if (input.name != null) {
    const name = clampText(input.name, 120);
    if (!name) return { error: "Podaj nazwę" };
    doc.name = name;
  }
  if (input.description != null) doc.description = clampText(input.description, 400);
  if (input.range != null) {
    const range = normalizeRange(input.range);
    if (range.error) return range;
    doc.range = range.range;
    doc.markModified("range");
  }
  if (input.widgets != null) {
    if (options.allowedSurveyIds) {
      const previous = new Set(collectSurveyIds(doc.widgets));
      for (const surveyId of collectSurveyIds(input.widgets)) {
        if (!options.allowedSurveyIds.has(surveyId) && !previous.has(surveyId)) return { error: "Nie znaleziono ankiety", status: 404 };
      }
    }
    const bundle = await teamBundle(teamId);
    const widgets = normalizeList(input.widgets, bundle);
    if (widgets.error) return widgets;
    doc.widgets = widgets.widgets;
    doc.markModified("widgets");
  }
  await doc.save();
  return getDashboard(teamId, id);
}

export async function deleteDashboard(teamId, id) {
  await connectDb();
  if (!mongoose.isValidObjectId(id)) return { error: "Nie znaleziono dashboardu", status: 404 };
  const removed = await Dashboard.findOneAndDelete({ _id: id, teamId });
  if (!removed) return { error: "Nie znaleziono dashboardu", status: 404 };
  await deleteNodeGrants(teamId, "dashboard", removed._id);
  return { ok: true };
}

export async function dashboardProperties(teamId, allowedIds) {
  const bundle = await teamBundle(teamId);
  if (!allowedIds) return bundle.properties;
  return filterDashboardProperties(bundle.properties, allowedIds);
}

export async function queryDashboard(teamId, input = {}, allowedIds) {
  const widgets = Array.isArray(input.widgets) && input.widgets.length ? input.widgets : input.widget ? [input.widget] : [];
  if (!widgets.length) return { error: "Podaj kafelek" };
  if (widgets.length > WIDGET_LIMIT) return { error: `Dashboard może mieć najwyżej ${WIDGET_LIMIT} kafelki` };
  if (allowedIds) {
    for (const surveyId of collectSurveyIds(widgets)) {
      if (!allowedIds.has(surveyId)) return { error: "Nie znaleziono ankiety", status: 404 };
    }
  }
  return evaluate(teamId, input.range || { preset: "30d" }, widgets, allowedIds);
}
