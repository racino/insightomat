import { timingSafeEqual } from "crypto";
import { after } from "next/server";
import { activeBranches } from "@/lib/branchDirectory";
import { attachBranchOptions, surveyUsesBranches } from "@/lib/branchList";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { chooseLocale, publicBundle, textFor } from "@/lib/i18n";
import { isContentBlock } from "@/lib/labels";
import { processResponseMedia, storeMediaUpload } from "@/lib/media";
import { formatAnswer, listQuestions, visibleQuestionIds, walkSurvey } from "@/lib/logic";
import { cleanRecordingAnswer, isRecording, recordingNeedsAnalysis } from "@/lib/recording";
import { captureQueryParams } from "@/lib/params";
import { Collector, Recipient, Survey, SurveyResponse } from "@/models";
import { logoMeta } from "@/lib/logo";
import { unlockValid } from "@/lib/unlock";

function sameText(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function loadBySlug(slug) {
  await connectDb();
  const collector = await Collector.findOne({ slug }).lean();
  if (!collector) return null;
  const survey = await Survey.findById(collector.surveyId).lean();
  if (!survey) return null;
  return { collector, survey };
}

export function closureReason(survey, collector, responseCount) {
  if (!survey.pages?.length || !survey.pages.some((page) => page.questions?.length)) return "closed_no_questions";
  if (survey.status === "draft") return "closed_draft";
  if (survey.status === "closed") return "closed_survey";
  if (collector.status !== "active") return "closed_collector";
  if (collector.closeAt && new Date(collector.closeAt) < new Date()) return "closed_deadline";
  if (collector.responseLimit && responseCount >= collector.responseLimit) return "closed_limit";
  return "";
}

function respondentLocale(survey, requested) {
  return chooseLocale({ locales: survey?.i18n?.locales, source: survey?.i18n?.source, requested });
}

function respondentText(survey, locale, key) {
  return textFor(survey, survey?.i18n, locale, key);
}

export async function getPublicState(slug, { recipientToken = "", unlockToken = "" } = {}) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return { state: "missing" };
  const { collector, survey } = loaded;
  const count = await SurveyResponse.countDocuments({ collectorId: collector._id });
  const reasonCode = closureReason(survey, collector, count);
  const logo = logoMeta(survey);
  const i18n = publicBundle(survey, survey.i18n);
  const base = { theme: survey.theme, title: survey.title, i18n, ...logo };
  if (reasonCode) return { state: "closed", reasonCode, ...base };
  if (collector.type === "email") {
    if (!recipientToken) return { state: "closed", reasonCode: "closed_invite", ...base };
    const recipient = await Recipient.findOne({ collectorId: collector._id, token: recipientToken }).lean();
    if (!recipient) return { state: "closed", reasonCode: "closed_invite_bad", ...base };
    if (recipient.status === "completed") return { state: "closed", reasonCode: "closed_done", ...base };
  }
  const needsPassword = Boolean(collector.password) && !(await unlockValid(unlockToken, slug));
  const branches = !needsPassword && surveyUsesBranches(survey) ? await activeBranches(survey.teamId) : [];
  return {
    state: needsPassword ? "password" : "open",
    ...base,
    survey: {
      id: String(survey._id),
      title: survey.title,
      description: survey.description || "",
      theme: survey.theme,
      pages: survey.pages || [],
      i18n,
      ...logo,
    },
    recipientToken: collector.type === "email" ? recipientToken : "",
    branches,
  };
}

export async function checkCollectorPassword(slug, password, locale) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  if (!loaded.collector.password) return { ok: true };
  if (!sameText(password || "", loaded.collector.password)) {
    const code = respondentLocale(loaded.survey, locale);
    return { error: respondentText(loaded.survey, code, "chrome.password_bad"), status: 401 };
  }
  return { ok: true };
}

export async function markOpened(slug, token) {
  if (!token) return;
  const loaded = await loadBySlug(slug);
  if (!loaded || loaded.collector.type !== "email") return;
  await Recipient.updateOne(
    { collectorId: loaded.collector._id, token, status: { $in: ["pending", "sent"] } },
    { status: "opened", openedAt: new Date() }
  );
}

export async function submitResponse({ slug, recipientToken = "", unlockToken = "", answers, path, startedAt, params, locale }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };

  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  const { survey, collector } = loaded;
  const code = respondentLocale(survey, locale);
  const say = (key) => respondentText(survey, code, key);
  if (state.state === "closed") return { error: say(`chrome.${state.reasonCode}`), status: 403 };
  if (state.state === "password") return { error: say("chrome.password_required"), status: 401 };

  const directory = surveyUsesBranches(survey) ? await activeBranches(survey.teamId) : [];
  const answered = attachBranchOptions(survey, directory);
  const walked = walkSurvey(answered, answers || {}, path);
  if (!walked.ok) return { error: say(walked.error), status: 400 };

  const count = await SurveyResponse.countDocuments({ collectorId: collector._id });
  const reason = closureReason(survey, collector, count);
  if (reason) return { error: say(`chrome.${reason}`), status: 403 };

  const questions = new Map(listQuestions(answered).map((question) => [question.id, question]));
  const stored = [];
  for (const id of visibleQuestionIds(survey, walked.path)) {
    const question = questions.get(id);
    if (!question || isContentBlock(question.type)) continue;
    const raw = answers?.[id] ?? null;
    if (isRecording(question.type)) {
      const clean = cleanRecordingAnswer(survey._id, question, raw);
      const provided = raw != null && raw !== "";
      if (!clean && (question.required || provided)) return { error: say("chrome.media_missing"), status: 400 };
      if (!clean) continue;
      stored.push({
        questionId: id,
        type: question.type,
        title: question.title,
        value: clean,
        display: formatAnswer(question, clean),
        ...(recordingNeedsAnalysis(question)
          ? { analysis: { status: "pending", transcript: "", summary: "", topics: [], error: "" } }
          : {}),
      });
      continue;
    }
    const value = typeof raw === "string" ? raw.slice(0, 5000) : raw;
    stored.push({
      questionId: id,
      type: question.type,
      title: question.title,
      value,
      display: formatAnswer(question, value),
    });
  }

  let recipient = null;
  if (collector.type === "email") {
    recipient = await Recipient.findOneAndUpdate(
      { collectorId: collector._id, token: recipientToken, status: { $ne: "completed" } },
      { status: "completed", completedAt: new Date() },
      { new: true }
    );
    if (!recipient) return { error: say("chrome.closed_done"), status: 409 };
  }

  const completedAt = new Date();
  const start = new Date(startedAt);
  const started = Number.isNaN(start.getTime()) || start > completedAt ? completedAt : start;
  try {
    const created = await SurveyResponse.create({
      surveyId: survey._id,
      teamId: survey.teamId,
      collectorId: collector._id,
      recipientId: recipient?._id || null,
      recipientEmail: recipient?.email || "",
      answers: stored,
      params: captureQueryParams(params),
      path: walked.path,
      startedAt: started,
      completedAt,
      durationMs: Math.max(0, completedAt.getTime() - started.getTime()),
      locale: code,
      status: "completed",
    });
    if (stored.some((item) => item.analysis?.status === "pending")) {
      const responseId = String(created._id);
      try {
        after(() => processResponseMedia(responseId).catch((error) => {
          console.error("Nagranie:", error?.message || error);
        }));
      } catch (error) {
        console.error("Nagranie:", error?.message || error);
      }
    }
  } catch (error) {
    if (recipient) {
      await Recipient.updateOne({ _id: recipient._id }, { status: "opened", completedAt: null });
    }
    throw error;
  }
  return { ok: true };
}

export async function preparePublicMedia({ slug, recipientToken = "", unlockToken = "", questionId, contentType, size, durationMs, locale, readBody }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };
  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  const code = respondentLocale(loaded.survey, locale);
  const say = (key) => respondentText(loaded.survey, code, key);
  if (state.state === "closed") return { error: say(`chrome.${state.reasonCode}`), status: 403 };
  if (state.state === "password") return { error: say("chrome.password_required"), status: 401 };
  const stored = await storeMediaUpload({
    survey: state.survey,
    questionId,
    contentType,
    size,
    durationMs,
    readBody,
  });
  if (stored.error) return { error: say(stored.error), status: stored.status || 400 };
  return stored;
}

export async function publicTheme(slug) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return null;
  const logo = logoMeta(loaded.survey);
  return {
    title: loaded.survey.title,
    theme: loaded.survey.theme,
    i18n: publicBundle(loaded.survey, loaded.survey.i18n),
    ...logo,
  };
}

export function collectorUrl(slug) {
  return `${appUrl()}/a/${slug}`;
}
