import { createHash } from "crypto";
import mongoose from "mongoose";
import { publicBundle } from "@/lib/i18n";
import { logoMeta } from "@/lib/logo";
import { normalizePages, normalizeTheme } from "@/lib/shape";
import { clampText, plain } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { connectDb } from "@/lib/db";
import { Survey, SurveyRevision } from "@/models";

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

export function contentOf(source) {
  const pages = normalizePages(source?.pages);
  return {
    title: clampText(source?.title, 200) || "Nowa ankieta",
    description: clampText(source?.description, 4000),
    pages: pages.ok ? pages.pages : plain(source?.pages || []),
    theme: normalizeTheme(source?.theme),
  };
}

export function contentHash(content) {
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

export function editorView(survey) {
  const live = contentOf(survey);
  const draft = survey.draft ? contentOf(survey.draft) : null;
  const hasUnpublishedChanges = Boolean(draft) && contentHash(draft) !== contentHash(live);
  const source = hasUnpublishedChanges ? draft : live;
  return {
    title: source.title,
    description: source.description,
    pages: source.pages,
    theme: source.theme,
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
  }
  const prevOrder = prevList.map((question) => question.id).join("\0");
  const nextOrder = nextList.map((question) => question.id).join("\0");
  const prevPages = (previous.pages || []).map((page) => [page.id, page.title, page.description || ""]);
  const nextPages = (next.pages || []).map((page) => [page.id, page.title, page.description || ""]);
  const pagesChanged = JSON.stringify(prevPages) !== JSON.stringify(nextPages);

  if (added && !removed && !edited) bits.push(added === 1 ? "Dodano pytanie" : `Dodano pytania (${added})`);
  else if (removed && !added && !edited) bits.push(removed === 1 ? "Usunięto pytanie" : `Usunięto pytania (${removed})`);
  else if (added || removed || edited || prevOrder !== nextOrder) bits.push("Zmiana pytań");
  if (pagesChanged) bits.push("Zmiana stron");
  if (logicChanged) bits.push("Zmiana logiki");
  if (JSON.stringify(previous.theme) !== JSON.stringify(next.theme)) bits.push("Zmiana wyglądu");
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
    theme: content.theme,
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
      const match = await SurveyRevision.findOne({ surveyId: survey._id, contentHash: contentHash(contentOf(survey)) }).sort({ number: -1 });
      if (match) survey.publishedRevisionId = match._id;
    }
    return;
  }
  const revision = await insertRevision(survey, contentOf(survey), author, "Stan początkowy");
  survey.publishedRevisionId = revision._id;
}

function draftState(survey) {
  const live = contentOf(survey);
  const changed = Boolean(survey.draft) && contentHash(contentOf(survey.draft)) !== contentHash(live);
  return {
    ok: true,
    hasUnpublishedChanges: changed,
    previewUrl: previewPath(survey.draftPreviewToken),
  };
}

export async function saveDraft(survey, body, author) {
  const base = survey.draft ? contentOf(survey.draft) : contentOf(survey);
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
  }
  if (body.theme != null) base.theme = normalizeTheme(body.theme);

  const next = contentOf(base);
  await ensurePreviewToken(survey);
  await ensureBaseline(survey, author);
  const changed = contentHash(next) !== contentHash(contentOf(survey));
  survey.draft = changed
    ? {
        title: next.title,
        description: next.description,
        pages: next.pages,
        theme: next.theme,
        updatedAt: new Date(),
        updatedBy: author?.id || null,
      }
    : null;
  survey.markModified("draft");
  await survey.save();
  return draftState(survey);
}

export async function checkpointDraft(survey, author) {
  await ensurePreviewToken(survey);
  await ensureBaseline(survey, author);
  if (survey.draft) {
    const content = contentOf(survey.draft);
    const hash = contentHash(content);
    const same = await SurveyRevision.exists({ surveyId: survey._id, contentHash: hash });
    if (!same) {
      const latest = await SurveyRevision.findOne({ surveyId: survey._id }).sort({ number: -1 });
      await insertRevision(survey, content, author, summarizeChange(latest ? contentOf(latest) : null, content));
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
  return insertRevision(survey, content, author, summarizeChange(latest ? contentOf(latest) : null, content));
}

export async function publishDraft(survey, author) {
  await ensurePreviewToken(survey);
  await ensureBaseline(survey, author);
  if (!survey.draft) {
    await survey.save();
    return draftState(survey);
  }
  const content = contentOf(survey.draft);
  const revision = await revisionForContent(survey, content, author);
  survey.title = content.title;
  survey.description = content.description;
  survey.pages = content.pages;
  survey.theme = content.theme;
  survey.markModified("pages");
  survey.markModified("theme");
  survey.draft = null;
  survey.markModified("draft");
  survey.publishedRevisionId = revision._id;
  await survey.save();
  return draftState(survey);
}

export async function discardDraft(survey, author) {
  await checkpointDraft(survey, author);
  survey.draft = null;
  survey.markModified("draft");
  await survey.save();
  return draftState(survey);
}

export async function restoreRevision(survey, revisionId, target, author) {
  if (!mongoose.isValidObjectId(revisionId)) return { error: "Nie znaleziono wersji", status: 404 };
  const revision = await SurveyRevision.findOne({ _id: revisionId, surveyId: survey._id });
  if (!revision) return { error: "Nie znaleziono wersji", status: 404 };
  await checkpointDraft(survey, author);
  const content = contentOf(revision);
  if (target === "live") {
    survey.title = content.title;
    survey.description = content.description;
    survey.pages = content.pages;
    survey.theme = content.theme;
    survey.markModified("pages");
    survey.markModified("theme");
    survey.draft = null;
    survey.markModified("draft");
    survey.publishedRevisionId = revision._id;
    await survey.save();
    return draftState(survey);
  }
  if (target === "draft") {
    const changed = contentHash(content) !== contentHash(contentOf(survey));
    survey.draft = changed
      ? {
          title: content.title,
          description: content.description,
          pages: content.pages,
          theme: content.theme,
          updatedAt: new Date(),
          updatedBy: author?.id || null,
        }
      : null;
    survey.markModified("draft");
    await survey.save();
    return draftState(survey);
  }
  return { error: "Wybierz, czy wczytać kopię roboczą, czy opublikować" };
}

export async function listRevisions(survey) {
  const rows = await SurveyRevision.find({ surveyId: survey._id }).sort({ number: -1 }).limit(200).lean();
  const liveId = survey.publishedRevisionId ? String(survey.publishedRevisionId) : "";
  return rows.map((row) => ({
    id: String(row._id),
    number: row.number,
    summary: row.summary || "Zmiana treści",
    authorName: row.authorName || "Nieznany",
    createdAtLabel: row.createdAt ? formatRevisionTime(row.createdAt) : "",
    previewUrl: previewPath(row.previewToken),
    live: String(row._id) === liveId,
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
      survey: {
        id: String(survey._id),
        title: view.title,
        description: view.description,
        pages: view.pages,
        theme: view.theme,
        i18n: publicBundle(view, survey.i18n),
        ...logoMeta(survey),
      },
    };
  }
  const revision = await SurveyRevision.findOne({ previewToken: value }).lean();
  if (!revision) return null;
  const owner = await Survey.findById(revision.surveyId).select("i18n").lean();
  const content = contentOf(revision);
  return {
    label: `Wersja ${revision.number}${revision.createdAt ? ` z ${formatRevisionTime(revision.createdAt)}` : ""}`,
    detail: revision.summary || "Zmiana treści",
    survey: { ...content, i18n: publicBundle(content, owner?.i18n) },
  };
}
