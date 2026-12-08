import { cache } from "react";
import mongoose from "mongoose";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { listQuestions } from "@/lib/logic";
import { nodeAccess } from "@/lib/library";
import { logoMeta } from "@/lib/logo";
import { defaultEmailBody, defaultEmailSubject } from "@/lib/mail";
import { accessModeOf, campaignPhase, launchLocked, warsawInput } from "@/lib/campaign";
import { collectorMailView } from "@/lib/mailing";
import { editorView } from "@/lib/revisions";
import { normalizeI18n, publicBundle, stringCatalog, pruneTranslations } from "@/lib/i18n";
import { blankSurvey, normalizeSurvey } from "@/lib/shape";
import { modelView } from "@/lib/pii";
import { presentProbe } from "@/lib/probe";
import { formatFiles, presentFiles } from "@/lib/files";
import { formatRecording, presentRecording } from "@/lib/recording";
import { responseColumns, responseValues } from "@/lib/export";
import { answerDisplay, summarize } from "@/lib/summary";
import { applyTopicLists, teamTopicLists } from "@/lib/topicLists";
import { surveyWithBranches } from "@/lib/branchSurvey";
import { applyQuestionFilter, readFilters } from "@/lib/resultFilter";
import { resultQuestionChoices } from "@/lib/resultQuestions";
import { listSavedFilters } from "@/lib/savedFilters";
import { randomToken } from "@/lib/tokens";
import { plain } from "@/lib/text";
import { presentWidget } from "@/lib/widget";
import { Collector, Invite, Membership, Recipient, Survey, SurveyResponse, Team, User } from "@/models";

function iso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function localInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function campaignFields(collector, counts, includeDesign) {
  const stats = {
    pending: counts.pending || 0,
    sent: counts.sent || 0,
    rejected: counts.rejected || 0,
    started: counts.started || 0,
    completed: counts.completed || 0,
  };
  const followups = Array.isArray(collector.followups) ? collector.followups : [];
  return {
    accessMode: accessModeOf(collector),
    sendAt: iso(collector.sendAt),
    sendAtLocal: warsawInput(collector.sendAt),
    armedAt: iso(collector.armedAt),
    embeddedQuestion: Boolean(collector.embeddedQuestion),
    followupsEnabled: Boolean(collector.followupsEnabled),
    followups: followups.map((item, index) => ({
      id: String(item?.id || `f${index + 1}`),
      delayDays: Number(item?.delayDays) || 1,
      subject: String(item?.subject || ""),
      html: String(item?.html || ""),
      design: includeDesign ? item?.design || null : null,
    })),
    phase: campaignPhase(collector, stats),
    pendingCount: stats.pending,
    sentCount: stats.sent,
    rejectedCount: stats.rejected,
    startedCount: stats.started,
    launchLocked: launchLocked(stats),
  };
}

async function uniqueSlug() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = randomToken(9);
    const exists = await Collector.exists({ slug });
    if (!exists) return slug;
  }
  return randomToken(12);
}

async function countsFor(ids) {
  if (!ids.length) return new Map();
  const rows = await SurveyResponse.aggregate([
    { $match: { surveyId: { $in: ids } } },
    { $group: { _id: "$surveyId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.n]));
}

export async function teamSurveys(teamId) {
  await connectDb();
  const surveys = await Survey.find({ teamId }).sort({ updatedAt: -1 }).lean();
  const counts = await countsFor(surveys.map((survey) => survey._id));
  const items = surveys.map((survey) => ({
    id: String(survey._id),
    title: survey.title,
    description: survey.description || "",
    status: survey.status,
    updatedAt: iso(survey.updatedAt),
    responses: counts.get(String(survey._id)) || 0,
  }));
  return {
    items,
    responses: items.reduce((sum, item) => sum + item.responses, 0),
    open: items.filter((item) => item.status === "open").length,
  };
}

export async function createSurvey({ teamId, userId, draft, preserveStatus = false, folderId = null, position = 0, locale = "en" }) {
  await connectDb();
  const source = locale === "pl" ? "pl" : "en";
  const seeded = draft || blankSurvey(source);
  if (!seeded.i18n) seeded.i18n = { source, locales: [source] };
  const normalized = normalizeSurvey(seeded);
  if (!normalized.ok) throw new Error(normalized.error || "Could not create the survey");
  const storedI18n = normalizeI18n(seeded.i18n);
  const i18n = pruneTranslations(storedI18n, stringCatalog(normalized.survey, storedI18n.source));
  const survey = await Survey.create({
    teamId,
    createdBy: userId,
    folderId: folderId || null,
    position: Number.isInteger(position) ? position : 0,
    title: normalized.survey.title,
    description: normalized.survey.description,
    status: preserveStatus ? (normalized.survey.status === "open" ? "open" : "closed") : "open",
    theme: normalized.survey.theme,
    pages: normalized.survey.pages,
    i18n,
  });
  await Collector.create({
    surveyId: survey._id,
    teamId,
    type: "link",
    name: "Link",
    slug: await uniqueSlug(),
    status: "active",
    emailSubject: defaultEmailSubject(source),
    emailBody: defaultEmailBody(source),
  });
  return survey;
}

export async function surveyInTeam(teamId, id) {
  await connectDb();
  if (!mongoose.isValidObjectId(id)) return null;
  return Survey.findOne({ _id: id, teamId });
}

export function loadWorkspace(ctx, surveyId) {
  return loadWorkspaceCached(String(ctx.teamId), String(ctx.user?.id || ""), String(ctx.role || ""), String(surveyId || ""));
}

const loadWorkspaceCached = cache(async (teamId, userId, role, surveyId) => {
  const access = await nodeAccess({ teamId, user: { id: userId }, role }, "survey", surveyId);
  if (access === "none") return null;
  const survey = await surveyInTeam(teamId, surveyId);
  if (!survey) return null;
  const includeSecrets = access === "edit";
  const withMailDesign = access === "edit";
  const [collectors, responseRows, recipientRows] = await Promise.all([
    Collector.find({ surveyId: survey._id }).sort({ createdAt: 1 }).lean(),
    SurveyResponse.aggregate([
      { $match: { surveyId: survey._id } },
      { $group: { _id: "$collectorId", n: { $sum: 1 } } },
    ]),
    Recipient.aggregate([
      { $match: { surveyId: survey._id } },
      {
        $group: {
          _id: "$collectorId",
          n: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
          sent: { $sum: { $cond: [{ $ne: ["$sentAt", null] }, 1, 0] } },
          started: { $sum: { $cond: [{ $ne: ["$startedAt", null] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
        },
      },
    ]),
  ]);
  const responseMap = new Map(responseRows.map((row) => [String(row._id), row.n]));
  const recipientMap = new Map(recipientRows.map((row) => [String(row._id), row]));
  const view = editorView(survey);
  const logo = logoMeta(survey, view.logo);
  return {
    survey: {
      id: String(survey._id),
      title: view.title,
      description: view.description,
      status: survey.status,
      theme: view.theme,
      pages: view.pages,
      variables: view.variables || [],
      i18n: publicBundle(view, view.i18n),
      ...logo,
      hasUnpublishedChanges: view.hasUnpublishedChanges,
      versioning: survey.versioning !== false,
      previewUrl: view.previewUrl,
      aiSummary: survey.aiSummary
        ? { ...survey.aiSummary, createdAt: iso(survey.aiSummary.createdAt) || survey.aiSummary.createdAt }
        : null,
      updatedAt: iso(survey.updatedAt),
    },
    responseCount: [...responseMap.values()].reduce((sum, value) => sum + value, 0),
    access,
    collectors: collectors.map((collector) => ({
      id: String(collector._id),
      type: collector.type,
      name: collector.name,
      slug: collector.slug,
      subdomain: collector.subdomain || "",
      url: collector.type === "link" && collector.subdomain ? `https://${collector.subdomain}.insightomat.com` : `${appUrl()}/a/${collector.slug}`,
      classicUrl: `${appUrl()}/a/${collector.slug}`,
      status: collector.status,
      hasPassword: Boolean(collector.password),
      password: includeSecrets ? collector.password || "" : "",
      responseLimit: collector.responseLimit || "",
      closeAt: localInput(collector.closeAt),
      ...collectorMailView(collector, withMailDesign),
      ...(collector.type === "widget"
        ? {
            widget: presentWidget(collector.widget),
            scriptUrl: `${appUrl()}/w/${collector.slug}`,
          }
        : {}),
      responses: responseMap.get(String(collector._id)) || 0,
      recipientCount: recipientMap.get(String(collector._id))?.n || 0,
      completedCount: recipientMap.get(String(collector._id))?.completed || 0,
      ...(collector.type === "email"
        ? campaignFields(collector, recipientMap.get(String(collector._id)) || {}, withMailDesign)
        : {}),
    })),
  };
});

export function responseFilter(survey, filters = {}) {
  const query = { surveyId: survey._id, teamId: survey.teamId };
  if (filters.collector && mongoose.isValidObjectId(filters.collector)) query.collectorId = filters.collector;
  if (filters.from || filters.to) {
    query.completedAt = {};
    if (filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from)) query.completedAt.$gte = new Date(`${filters.from}T00:00:00`);
    if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to)) query.completedAt.$lte = new Date(`${filters.to}T23:59:59.999`);
    if (!Object.keys(query.completedAt).length) delete query.completedAt;
  }
  return applyQuestionFilter(query, survey, filters);
}

export function resultFilters(searchParams = {}) {
  return readFilters(searchParams);
}

export function resultPage(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Math.floor(Number(raw));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

const RESPONSE_PAGE_SIZE = 100;

function objectKeys(field) {
  return {
    $cond: [
      { $eq: [{ $type: `$${field}` }, "object"] },
      { $map: { input: { $objectToArray: `$${field}` }, as: "item", in: "$$item.k" } },
      [],
    ],
  };
}

function sortedFieldKeys(items) {
  return (items || [])
    .map((item) => item._id)
    .filter((key) => typeof key === "string" && key)
    .sort((left, right) => left.localeCompare(right, "pl"));
}

async function responseFieldKeys(query) {
  const [row] = await SurveyResponse.aggregate([
    { $match: query },
    { $project: { paramKeys: objectKeys("params"), attributeKeys: objectKeys("attributes") } },
    {
      $facet: {
        params: [{ $unwind: "$paramKeys" }, { $group: { _id: "$paramKeys" } }],
        attributes: [{ $unwind: "$attributeKeys" }, { $group: { _id: "$attributeKeys" } }],
      },
    },
  ]);
  return { params: sortedFieldKeys(row?.params), attributes: sortedFieldKeys(row?.attributes) };
}

export async function surveyCollectorOptions(teamId, surveyId) {
  const survey = await surveyInTeam(teamId, surveyId);
  if (!survey) return null;
  const collectors = await Collector.find({ surveyId: survey._id }).sort({ createdAt: 1 }).select("name type").lean();
  return collectors.map((collector) => ({
    id: String(collector._id),
    name: collector.name,
    type: collector.type,
  }));
}

async function loadResultSurvey(teamId, surveyId) {
  const found = await surveyInTeam(teamId, surveyId);
  if (!found) return null;
  return surveyWithBranches(found);
}

export async function resultBar(teamId, surveyId) {
  const survey = await loadResultSurvey(teamId, surveyId);
  if (!survey) return null;
  const [collectors, savedFilters] = await Promise.all([
    Collector.find({ surveyId: survey._id }).sort({ createdAt: 1 }).select("name type").lean(),
    listSavedFilters(teamId, String(survey._id)),
  ]);
  return {
    collectors: collectors.map((collector) => ({
      id: String(collector._id),
      name: collector.name,
      type: collector.type,
    })),
    questions: resultQuestionChoices(survey),
    savedFilters,
  };
}

async function scoredSurvey(survey) {
  const plain = typeof survey.toObject === "function" ? survey.toObject() : survey;
  return applyTopicLists(plain, await teamTopicLists(survey.teamId));
}

export async function responsePage(teamId, surveyId, filters, page = 1, { forModel = false } = {}) {
  const survey = await loadResultSurvey(teamId, surveyId);
  if (!survey) return null;
  const query = responseFilter(survey, filters);
  const requested = resultPage(page);
  const [total, collectors, keys, fullSurvey] = await Promise.all([
    SurveyResponse.countDocuments(query),
    Collector.find({ surveyId: survey._id }).select("name").lean(),
    responseFieldKeys(query),
    scoredSurvey(survey),
  ]);
  const pages = total ? Math.ceil(total / RESPONSE_PAGE_SIZE) : 0;
  const current = pages ? Math.min(requested, pages) : 1;
  const stored = total
    ? await SurveyResponse.find(query)
        .sort({ completedAt: -1, _id: -1 })
        .skip((current - 1) * RESPONSE_PAGE_SIZE)
        .limit(RESPONSE_PAGE_SIZE)
        .lean()
    : [];
  const { survey: scored, rows } = forModel ? modelView(fullSurvey, stored) : { survey: fullSurvey, rows: stored };
  const names = new Map(collectors.map((collector) => [String(collector._id), collector.name]));
  const columns = responseColumns(scored, keys.params, keys.attributes);
  return {
    page: current,
    pageSize: RESPONSE_PAGE_SIZE,
    total,
    pages,
    columns,
    rows: rows.map((response) => ({
      id: String(response._id),
      cells: responseValues(response, scored, names, keys.params, keys.attributes).map((value) =>
        value == null || value === "" ? "" : String(value)
      ),
    })),
  };
}

export async function resultsBundle(teamId, surveyId, filters, { includeResponses = true, forModel = false } = {}) {
  const loaded = await loadResultSurvey(teamId, surveyId);
  if (!loaded) return null;
  const query = responseFilter(loaded, filters);
  const total = await SurveyResponse.countDocuments(query);
  const stored = await SurveyResponse.find(query).sort({ completedAt: -1 }).limit(10000).lean();
  const collectors = await Collector.find({ surveyId: loaded._id }).lean();
  const names = new Map(collectors.map((collector) => [String(collector._id), collector.name]));
  const fullScored = applyTopicLists(loaded, await teamTopicLists(loaded.teamId));
  const { survey: scored, rows } = forModel ? modelView(fullScored, stored) : { survey: fullScored, rows: stored };
  const survey = forModel ? modelView(loaded, []).survey : loaded;
  const questions = listQuestions(survey);
  return {
    survey: {
      id: String(survey._id),
      title: survey.title,
      aiSummary: survey.aiSummary
        ? { ...survey.aiSummary, createdAt: iso(survey.aiSummary.createdAt) || survey.aiSummary.createdAt }
        : null,
    },
    total,
    limited: total > rows.length,
    summary: summarize(scored, rows),
    collectors: collectors.map((collector) => ({
      id: String(collector._id),
      name: collector.name,
      type: collector.type,
    })),
    responses: includeResponses ? rows.slice(0, 100).map((response) => ({
      id: String(response._id),
      completedAt: iso(response.completedAt),
      collectorName: names.get(String(response.collectorId)) || "Usunięty kolektor",
      recipientEmail: response.recipientEmail || "",
      attributes: response.attributes && typeof response.attributes === "object" && !Array.isArray(response.attributes) ? response.attributes : {},
      durationMs: response.durationMs || 0,
      locale: response.locale || "",
      params: response.params && typeof response.params === "object" && !Array.isArray(response.params) ? response.params : {},
      items: (response.answers || []).map((answer) => {
        const question = questions.find((item) => item.id === answer.questionId);
        const files = presentFiles(question || { type: answer.type }, answer);
        const media = files.length ? null : presentRecording(question || { type: answer.type, settings: {} }, answer);
        const fallback = { type: answer.type, options: [], rows: [], columns: [], settings: {} };
        const probe = presentProbe(answer.value, question?.type || answer.type, answer.analysis, question?.settings);
        return {
          title: answer.title || question?.title || "Pytanie",
          value: files.length ? formatFiles(answer.value) : media ? formatRecording(question || fallback, answer.value) : answerDisplay(question || fallback, answer),
          media,
          files,
          probe,
        };
      }),
    })) : [],
  };
}

export async function exportRows(teamId, surveyId, filters) {
  const survey = await loadResultSurvey(teamId, surveyId);
  if (!survey) return null;
  const rows = await SurveyResponse.find(responseFilter(survey, filters)).sort({ completedAt: -1 }).limit(10000).lean();
  const collectors = await Collector.find({ surveyId: survey._id }).lean();
  const scored = await scoredSurvey(survey);
  return {
    survey: scored,
    rows,
    names: new Map(collectors.map((collector) => [String(collector._id), collector.name])),
    summary: summarize(scored, rows),
  };
}

export async function teamRoster(teamId, { invites: withInvites = false } = {}) {
  await connectDb();
  const team = await Team.findById(teamId).lean();
  if (!team) return null;
  const memberships = await Membership.find({ teamId }).lean();
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).select("name email").lean();
  const people = new Map(users.map((user) => [String(user._id), user]));
  const members = memberships
    .map((item) => ({
      id: String(item.userId),
      name: people.get(String(item.userId))?.name || "Osoba",
      email: people.get(String(item.userId))?.email || "",
      role: item.role,
    }))
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));
  let invites = [];
  if (withInvites) {
    const pending = await Invite.find({ teamId, status: "pending", expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
    const known = new Set(
      (await User.find({ email: { $in: pending.map((invite) => invite.email) } }).select("email").lean()).map((user) => user.email),
    );
    invites = pending.map((invite) => ({
      id: String(invite._id),
      email: invite.email,
      role: invite.role,
      url: `${appUrl()}/invite/${invite.token}`,
      activated: known.has(invite.email),
    }));
  }
  return {
    team: { id: String(team._id), name: team.name },
    members,
    invites,
  };
}

export async function freshSlug() {
  await connectDb();
  return uniqueSlug();
}
