import { createHash } from "crypto";
import mongoose from "mongoose";
import { normalizeI18n, publicBundle } from "@/lib/i18n";
import { logoMeta } from "@/lib/logo";
import { deleteR2Object } from "@/lib/r2";
import { publishBlock } from "@/lib/logicValidate";
import { normalizePages, normalizeTheme, normalizeVariables } from "@/lib/shape";
import { clampText, plain } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { connectDb } from "@/lib/db";
import { Survey, SurveyRevision } from "@/models";

function ownedLogoKey(surveyId, key) {
  const value = String(key || "");
  if (!new RegExp(`^insightomat/${surveyId}/\\d+\\.(png|jpg|webp|gif)$`).test(value)) return "";
  return value;
}

async function releaseUnusedLogo(survey, key) {
  const surveyId = survey?._id;
  const owned = ownedLogoKey(surveyId, key);
  if (!owned || !surveyId) return;
  if (String(survey.logo?.key || "") === owned) return;
  if (String(survey.draft?.logo?.key || "") === owned) return;
  const used = await SurveyRevision.exists({ surveyId, "logo.key": owned });
  if (used) return;
  await deleteR2Object(owned).catch(() => {});
}

export function previewPath(token) {
  return token ? `/podglad/${token}` : "";
}

export function formatRevisionTime(value) {
  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Warsaw",
  }).format(new Date(value));
}

function logoOf(logo) {
  const key = String(logo?.key || "");
  return {
    key,
    contentType: key ? String(logo?.contentType || "") : "",
    updatedAt: logo?.updatedAt || null,
  };
}

function bundleOf(parts) {
  const pages = normalizePages(parts?.pages);
  return {
    title: clampText(parts?.title, 200) || "Nowa ankieta",
    description: clampText(parts?.description, 4000),
    pages: pages.ok ? pages.pages : plain(parts?.pages || []),
    variables: normalizeVariables(parts?.variables),
    theme: normalizeTheme(parts?.theme),
    i18n: normalizeI18n(parts?.i18n),
    logo: logoOf(parts?.logo),
  };
}

function inherited(survey, source) {
  const own = source || {};
  return bundleOf({
    title: own.title == null ? survey.title : own.title,
    description: own.description == null ? survey.description : own.description,
    pages: own.pages == null ? survey.pages : own.pages,
    variables: own.variables == null ? survey.variables : own.variables,
    theme: own.theme == null ? survey.theme : own.theme,
    i18n: own.i18n == null ? survey.i18n : own.i18n,
    logo: own.logo == null ? survey.logo : own.logo,
  });
}

function liveBundle(survey) {
  return bundleOf(survey);
}

function draftBundle(survey) {
  if (!survey?.draft) return null;
  return inherited(survey, survey.draft);
}

function revisionBundle(survey, revision) {
  return inherited(survey, {
    title: revision.title,
    description: revision.description,
    pages: revision.pages,
    variables: revision.variables || [],
    theme: revision.theme,
    i18n: revision.i18n,
    logo: revision.logo,
  });
}

export function contentOf(source) {
  const bundle = bundleOf(source);
  return {
    title: bundle.title,
    description: bundle.description,
    pages: bundle.pages,
    variables: bundle.variables,
    theme: bundle.theme,
    i18n: bundle.i18n,
    logo: { key: bundle.logo.key, contentType: bundle.logo.contentType },
  };
}

function stableI18n(i18n) {
  const translations = {};
  for (const code of Object.keys(i18n?.translations || {}).sort()) {
    const bucket = i18n.translations[code] || {};
    const next = {};
    for (const key of Object.keys(bucket).sort()) next[key] = bucket[key];
    translations[code] = next;
  }
  return { source: i18n?.source || "pl", locales: i18n?.locales || [], translations };
}

export function contentHash(content) {
  const bundle = bundleOf(content);
  const stable = {
    title: bundle.title,
    description: bundle.description,
    pages: bundle.pages,
    variables: bundle.variables,
    theme: bundle.theme,
    i18n: stableI18n(bundle.i18n),
    logo: { key: bundle.logo.key, contentType: bundle.logo.contentType },
  };
  return createHash("sha256").update(JSON.stringify(stable)).digest("hex");
}

export function editorView(survey) {
  const live = liveBundle(survey);
  const draft = draftBundle(survey);
  const hasUnpublishedChanges = Boolean(draft) && contentHash(draft) !== contentHash(live);
  const source = hasUnpublishedChanges ? draft : live;
  return {
    title: source.title,
    description: source.description,
    pages: source.pages,
    variables: source.variables,
    theme: source.theme,
    i18n: source.i18n,
    logo: source.logo,
    hasUnpublishedChanges,
    previewUrl: previewPath(survey.draftPreviewToken),
  };
}

function questionsOf(pages) {
  const list = [];
  for (const page of pages || []) {
    for (const question of page.questions || []) list.push(question);
  }
  return list;
}

function withoutLogic(question) {
  return {
    id: question.id,
    type: question.type,
    title: question.title,
    description: question.description || "",
    required: Boolean(question.required),
    options: question.options || [],
    rows: question.rows || [],
    columns: question.columns || [],
    settings: question.settings || {},
  };
}

export function summarizeChange(previous, next) {
  if (!previous) return "Stan początkowy";
  const bits = [];
  if (previous.title !== next.title) bits.push("Zmiana tytułu");
  if ((previous.description || "") !== (next.description || "")) bits.push("Zmiana opisu");

  const prevList = questionsOf(previous.pages);
  const nextList = questionsOf(next.pages);
  const prevMap = new Map(prevList.map((question) => [question.id, question]));
  const nextMap = new Map(nextList.map((question) => [question.id, question]));
  const added = nextList.filter((question) => !prevMap.has(question.id)).length;
  const removed = prevList.filter((question) => !nextMap.has(question.id)).length;
  let edited = false;
  let logicChanged = false;
  for (const question of nextList) {
    const before = prevMap.get(question.id);
    if (!before) continue;
    if (JSON.stringify(withoutLogic(before)) !== JSON.stringify(withoutLogic(question))) edited = true;
    if (JSON.stringify(before.logic || []) !== JSON.stringify(question.logic || [])) logicChanged = true;
    if (JSON.stringify(before.displayCondition || null) !== JSON.stringify(question.displayCondition || null)) logicChanged = true;
  }
  const prevOrder = prevList.map((question) => question.id).join("\0");
  const nextOrder = nextList.map((question) => question.id).join("\0");
  const prevPages = (previous.pages || []).map((page) => [page.id, page.title, page.description || "", page.displayCondition || null, page.jumps || []]);
  const nextPages = (next.pages || []).map((page) => [page.id, page.title, page.description || "", page.displayCondition || null, page.jumps || []]);

  if (added && !removed && !edited) bits.push(added === 1 ? "Dodano pytanie" : `Dodano pytania (${added})`);
  else if (removed && !added && !edited) bits.push(removed === 1 ? "Usunięto pytanie" : `Usunięto pytania (${removed})`);
  else if (added || removed || edited || prevOrder !== nextOrder) bits.push("Zmiana pytań");
  if (JSON.stringify(prevPages.map((page) => page.slice(3))) !== JSON.stringify(nextPages.map((page) => page.slice(3)))) logicChanged = true;
  if (JSON.stringify(previous.variables || []) !== JSON.stringify(next.variables || [])) logicChanged = true;
  const structurePages = prevPages.map((page) => page.slice(0, 3));
  const structureNext = nextPages.map((page) => page.slice(0, 3));
  if (JSON.stringify(structurePages) !== JSON.stringify(structureNext)) bits.push("Zmiana stron");
  if (logicChanged) bits.push("Zmiana logiki");
  const lookChanged =
    JSON.stringify(previous.theme) !== JSON.stringify(next.theme) || (previous.logo?.key || "") !== (next.logo?.key || "");
  if (lookChanged) bits.push("Zmiana wyglądu");
  if (JSON.stringify(stableI18n(previous.i18n)) !== JSON.stringify(stableI18n(next.i18n))) bits.push("Zmiana języków");
  if (!bits.length) return "Zmiana treści";
  return bits.slice(0, 3).join(", ");
}

async function uniquePreviewToken() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = randomToken(18);
    const [surveyHit, revisionHit] = await Promise.all([
      Survey.exists({ draftPreviewToken: token }),
      SurveyRevision.exists({ previewToken: token }),
    ]);
    if (!surveyHit && !revisionHit) return token;
  }
  return randomToken(24);
}

async function ensurePreviewToken(survey) {
  if (survey.draftPreviewToken) return survey.draftPreviewToken;
  survey.draftPreviewToken = await uniquePreviewToken();
  return survey.draftPreviewToken;
}

async function insertRevision(survey, content, author, summary) {
  const latest = await SurveyRevision.findOne({ surveyId: survey._id }).sort({ number: -1 }).select("number").lean();
  return SurveyRevision.create({
    surveyId: survey._id,
    teamId: survey.teamId,
    number: (latest?.number || 0) + 1,
    title: content.title,
    description: content.description,
    pages: content.pages,
    variables: content.variables,
    theme: content.theme,
    i18n: content.i18n,
    logo: content.logo,
    contentHash: contentHash(content),
    summary,
    authorId: author?.id || null,
    authorName: author?.name || "",
    previewToken: await uniquePreviewToken(),
  });
}

async function ensureBaseline(survey, author) {
  const existing = await SurveyRevision.findOne({ surveyId: survey._id }).sort({ number: 1 });
  if (existing) {
    if (!survey.publishedRevisionId) {
      const match = await SurveyRevision.findOne({ surveyId: survey._id, contentHash: contentHash(liveBundle(survey)) }).sort({ number: -1 });
      if (match) survey.publishedRevisionId = match._id;
    }
    return;
  }
  const revision = await insertRevision(survey, liveBundle(survey), author, "Stan początkowy");
  survey.publishedRevisionId = revision._id;
}

function draftState(survey) {
  const pending = draftBundle(survey);
  const changed = Boolean(pending) && contentHash(pending) !== contentHash(liveBundle(survey));
  return {
    ok: true,
    hasUnpublishedChanges: changed,
    previewUrl: previewPath(survey.draftPreviewToken),
  };
}

function draftRecord(bundle, author) {
  return {
    title: bundle.title,
    description: bundle.description,
    pages: bundle.pages,
    variables: bundle.variables,
    theme: bundle.theme,
    i18n: bundle.i18n,
    logo: bundle.logo,
    updatedAt: new Date(),
    updatedBy: author?.id || null,
  };
}

function versioningOn(survey) {
  return survey?.versioning !== false;
}

async function refreshVersioning(survey) {
  const fresh = await Survey.findById(survey._id).select("versioning").lean();
  if (fresh) survey.versioning = fresh.versioning !== false;
}

function applyLive(survey, bundle) {
  survey.title = bundle.title;
  survey.description = bundle.description;
  survey.pages = bundle.pages;
  survey.variables = bundle.variables;
  survey.theme = bundle.theme;
  survey.i18n = bundle.i18n;
  survey.logo = {
    key: bundle.logo.key,
    contentType: bundle.logo.contentType,
    updatedAt: bundle.logo.updatedAt || null,
  };
  survey.markModified("pages");
  survey.markModified("variables");
  survey.markModified("theme");
  survey.markModified("i18n");
  survey.markModified("logo");
}

async function commitLive(survey, bundle, previousDraftKey = "") {
  const previousLogo = String(survey.logo?.key || "");
  applyLive(survey, bundle);
  survey.draft = null;
  survey.markModified("draft");
  await survey.save();
  if (previousLogo !== bundle.logo.key) await releaseUnusedLogo(survey, previousLogo);
  if (previousDraftKey && previousDraftKey !== bundle.logo.key && previousDraftKey !== previousLogo) {
    await releaseUnusedLogo(survey, previousDraftKey);
  }
  return draftState(survey);
}

export async function saveDraft(survey, body, author) {
  const base = draftBundle(survey) || liveBundle(survey);
  const previousDraftKey = String(survey.draft?.logo?.key || "");
  if (body.title != null) {
    const title = clampText(body.title, 200);
    if (!title) return { error: "Podaj tytuł" };
    base.title = title;
  }
  if (body.description != null) base.description = clampText(body.description, 4000);
  if (body.pages != null) {
    const normalized = normalizePages(body.pages);
    if (!normalized.ok) return { error: normalized.error };
    base.pages = normalized.pages;
    const lead = base.pages[0]?.questions?.[0];
    if (lead?.type === "text") {
      const title = clampText(lead.title, 200);
      if (title) base.title = title;
      base.description = clampText(lead.description, 4000);
    }
  }
  if (body.variables != null) base.variables = normalizeVariables(body.variables);
  if (body.theme != null) base.theme = normalizeTheme(body.theme);
  if (body.i18n != null) base.i18n = normalizeI18n(body.i18n);
  if (body.logo != null) {
    const nextLogo = logoOf(body.logo);
    const same = nextLogo.key && nextLogo.key === base.logo.key;
    base.logo = {
      ...nextLogo,
      updatedAt: same ? base.logo.updatedAt || body.logo.updatedAt || null : body.logo.updatedAt || new Date(),
    };
  }

  await ensurePreviewToken(survey);
  await refreshVersioning(survey);
  const changed = contentHash(base) !== contentHash(liveBundle(survey));
  if (!versioningOn(survey)) {
    if (!changed) {
      survey.draft = null;
      survey.markModified("draft");
      await survey.save();
      if (previousDraftKey && previousDraftKey !== String(survey.logo?.key || "")) await releaseUnusedLogo(survey, previousDraftKey);
      return draftState(survey);
    }
    const block = publishBlock(base);
    if (block) return { error: block, status: 400 };
    return commitLive(survey, base, previousDraftKey);
  }

  await ensureBaseline(survey, author);
  survey.draft = changed ? draftRecord(base, author) : null;
  survey.markModified("draft");
  await survey.save();
  const keptKey = String(survey.draft?.logo?.key || "");
  if (body.logo != null && previousDraftKey && previousDraftKey !== keptKey) await releaseUnusedLogo(survey, previousDraftKey);
  return draftState(survey);
}

export async function checkpointDraft(survey, author) {
  await refreshVersioning(survey);
  if (!versioningOn(survey)) return draftState(survey);
  await ensurePreviewToken(survey);
  await ensureBaseline(survey, author);
  const pending = draftBundle(survey);
  if (pending && contentHash(pending) !== contentHash(liveBundle(survey))) {
    const hash = contentHash(pending);
    const same = await SurveyRevision.exists({ surveyId: survey._id, contentHash: hash });
    if (!same) {
      const latest = await SurveyRevision.findOne({ surveyId: survey._id }).sort({ number: -1 });
      const previous = latest ? revisionBundle(survey, latest) : null;
      await insertRevision(survey, pending, author, summarizeChange(previous, pending));
    }
  }
  await survey.save();
  return draftState(survey);
}

async function revisionForContent(survey, content, author) {
  const hash = contentHash(content);
  const existing = await SurveyRevision.findOne({ surveyId: survey._id, contentHash: hash }).sort({ number: -1 });
  if (existing) return existing;
  const latest = await SurveyRevision.findOne({ surveyId: survey._id }).sort({ number: -1 });
  const previous = latest ? revisionBundle(survey, latest) : null;
  return insertRevision(survey, content, author, summarizeChange(previous, content));
}

export async function publishDraft(survey, author) {
  await refreshVersioning(survey);
  if (!versioningOn(survey)) return saveDraft(survey, {}, author);
  await ensurePreviewToken(survey);
  await ensureBaseline(survey, author);
  const pending = draftBundle(survey);
  if (!pending || contentHash(pending) === contentHash(liveBundle(survey))) {
    const orphan = String(survey.draft?.logo?.key || "");
    survey.draft = null;
    survey.markModified("draft");
    await survey.save();
    if (orphan) await releaseUnusedLogo(survey, orphan);
    return draftState(survey);
  }
  const block = publishBlock(pending);
  if (block) return { error: block, status: 400 };
  const previousLogo = String(survey.logo?.key || "");
  const revision = await revisionForContent(survey, pending, author);
  applyLive(survey, pending);
  survey.draft = null;
  survey.markModified("draft");
  survey.publishedRevisionId = revision._id;
  await survey.save();
  if (previousLogo !== pending.logo.key) await releaseUnusedLogo(survey, previousLogo);
  return draftState(survey);
}

export async function discardDraft(survey, author) {
  const draftKey = String(survey.draft?.logo?.key || "");
  await checkpointDraft(survey, author);
  survey.draft = null;
  survey.markModified("draft");
  await survey.save();
  if (draftKey) await releaseUnusedLogo(survey, draftKey);
  return draftState(survey);
}

export async function restoreRevision(survey, revisionId, target, author) {
  if (!mongoose.isValidObjectId(revisionId)) return { error: "Nie znaleziono wersji", status: 404 };
  const revision = await SurveyRevision.findOne({ _id: revisionId, surveyId: survey._id });
  if (!revision) return { error: "Nie znaleziono wersji", status: 404 };
  if (target !== "live" && target !== "draft") return { error: "Wybierz, czy wczytać kopię roboczą, czy opublikować" };
  const content = revisionBundle(survey, revision);
  if (!versioningOn(survey)) {
    const draftKey = String(survey.draft?.logo?.key || "");
    survey.publishedRevisionId = revision._id;
    return commitLive(survey, content, draftKey);
  }
  await checkpointDraft(survey, author);
  if (target === "live") {
    const previousLogo = String(survey.logo?.key || "");
    applyLive(survey, content);
    survey.draft = null;
    survey.markModified("draft");
    survey.publishedRevisionId = revision._id;
    await survey.save();
    if (previousLogo !== content.logo.key) await releaseUnusedLogo(survey, previousLogo);
    return draftState(survey);
  }
  if (target === "draft") {
    const changed = contentHash(content) !== contentHash(liveBundle(survey));
    survey.draft = changed ? draftRecord(content, author) : null;
    survey.markModified("draft");
    await survey.save();
    return draftState(survey);
  }
  return { error: "Wybierz, czy wczytać kopię roboczą, czy opublikować" };
}

export async function setSurveyVersioning(survey, enabled, author) {
  await refreshVersioning(survey);
  const next = Boolean(enabled);
  const pending = draftBundle(survey);
  const changed = Boolean(pending) && contentHash(pending) !== contentHash(liveBundle(survey));
  if (next && versioningOn(survey)) return { ...draftState(survey), versioning: true };
  if (!next && !versioningOn(survey) && !changed) return { ...draftState(survey), versioning: false };

  if (!next) {
    if (changed) {
      const block = publishBlock(pending);
      if (block) return { error: block, status: 400 };
      survey.versioning = false;
      const saved = await commitLive(survey, pending, String(survey.draft?.logo?.key || ""));
      return { ...saved, versioning: false };
    }
    const orphan = String(survey.draft?.logo?.key || "");
    survey.versioning = false;
    survey.draft = null;
    survey.markModified("draft");
    await survey.save();
    if (orphan && orphan !== String(survey.logo?.key || "")) await releaseUnusedLogo(survey, orphan);
    return { ...draftState(survey), versioning: false };
  }

  survey.versioning = true;
  await ensurePreviewToken(survey);
  await ensureBaseline(survey, author);
  const live = liveBundle(survey);
  const published = survey.publishedRevisionId
    ? await SurveyRevision.findOne({ _id: survey.publishedRevisionId, surveyId: survey._id }).select("contentHash").lean()
    : null;
  if (!published || published.contentHash !== contentHash(live)) {
    const revision = await revisionForContent(survey, live, author);
    survey.publishedRevisionId = revision._id;
  }
  await survey.save();
  return { ...draftState(survey), versioning: true };
}

export async function listRevisions(survey) {
  const rows = await SurveyRevision.find({ surveyId: survey._id }).sort({ number: -1 }).limit(200).lean();
  const liveId = survey.publishedRevisionId ? String(survey.publishedRevisionId) : "";
  const liveHash = contentHash(liveBundle(survey));
  const published = rows.find((row) => String(row._id) === liveId);
  const liveMatches = Boolean(published) && published.contentHash === liveHash;
  return rows.map((row) => ({
    id: String(row._id),
    number: row.number,
    summary: row.summary || "Zmiana treści",
    authorName: row.authorName || "Nieznany",
    createdAtLabel: row.createdAt ? formatRevisionTime(row.createdAt) : "",
    previewUrl: previewPath(row.previewToken),
    live: liveMatches && String(row._id) === liveId,
  }));
}

export async function resolvePreview(token) {
  const value = String(token || "");
  if (value.length < 16) return null;
  await connectDb();
  const survey = await Survey.findOne({ draftPreviewToken: value }).lean();
  if (survey) {
    const view = editorView(survey);
    return {
      label: view.hasUnpublishedChanges ? "Kopia robocza" : "Wersja na żywo",
      detail: view.hasUnpublishedChanges ? "Jeszcze nieopublikowana" : "To widzą respondenci",
      teamId: String(survey.teamId),
      survey: {
        id: String(survey._id),
        title: view.title,
        description: view.description,
        pages: view.pages,
        variables: view.variables,
        theme: view.theme,
        i18n: publicBundle(view, view.i18n),
        ...logoMeta(survey, view.logo),
      },
    };
  }
  const revision = await SurveyRevision.findOne({ previewToken: value }).lean();
  if (!revision) return null;
  const owner = await Survey.findById(revision.surveyId).select("i18n logo").lean();
  const content = revisionBundle(owner || {}, revision);
  const logo = revision.logo == null ? owner?.logo : revision.logo;
  return {
    label: `Wersja ${revision.number}${revision.createdAt ? ` z ${formatRevisionTime(revision.createdAt)}` : ""}`,
    detail: revision.summary || "Zmiana treści",
    teamId: String(revision.teamId || ""),
    survey: {
      title: content.title,
      description: content.description,
      pages: content.pages,
      variables: content.variables,
      theme: content.theme,
      i18n: publicBundle(content, content.i18n),
      ...logoMeta(owner, logo),
    },
  };
}
