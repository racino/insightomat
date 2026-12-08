import { timingSafeEqual } from "crypto";
import { after } from "next/server";
import { activeBranches } from "@/lib/branchDirectory";
import { attachBranchOptions, surveyUsesBranches } from "@/lib/branchList";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { probeFollowUp, probeSummary } from "@/lib/ai";
import { chooseLocale, languageEnglish, localizedSurvey, publicBundle, textFor } from "@/lib/i18n";
import { isContentBlock } from "@/lib/labels";
import { cleanFileAnswer, isFile } from "@/lib/files";
import { storeFileUpload } from "@/lib/fileStore";
import { processResponseMedia, storeMediaUpload } from "@/lib/media";
import { formatAnswer, listQuestions, walkSurvey } from "@/lib/logic";
import { anonymizeAnswer, anonymizeText, anonymizeTurns, stripsPii } from "@/lib/pii";
import { clampFollowups, cleanProbeTurns, probeNeedsAnalysis, probePrompt, sanitizeProbeAnswer } from "@/lib/probe";
import { cleanRecordingAnswer, isRecording, recordingNeedsAnalysis } from "@/lib/recording";
import { resolvePreview } from "@/lib/revisions";
import { recordUsage, tokenQuota } from "@/lib/usage";
import { captureQueryParams } from "@/lib/params";
import { accessModeOf } from "@/lib/campaign";
import { applyAttributesToSurvey, attributesFromInvite, plainAttributes } from "@/lib/contacts";
import { cleanDraft, captchaValid, readInviteSession, signInviteSession, turnstileConfigured, turnstileSiteKey } from "@/lib/inviteGate";
import { Collector, Recipient, Survey, SurveyResponse } from "@/models";
import { logoMeta } from "@/lib/logo";
import { randomToken } from "@/lib/tokens";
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
  if (survey.status !== "open") return "closed_survey";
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

function inviteDraft(invite, mode) {
  if (mode === "once" && !invite?.codeUsedAt) return null;
  if (!invite?.draftAnswers || typeof invite.draftAnswers !== "object" || Array.isArray(invite.draftAnswers)) return null;
  return { answers: invite.draftAnswers, pageId: invite.draftPageId || "" };
}

export async function getPublicState(slug, { recipientToken = "", unlockToken = "", inviteSession = "" } = {}) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return { state: "missing" };
  const { collector, survey } = loaded;
  const count = await SurveyResponse.countDocuments({ collectorId: collector._id });
  const reasonCode = closureReason(survey, collector, count);
  const logo = logoMeta(survey);
  const i18n = publicBundle(survey, survey.i18n);
  const base = { theme: survey.theme, title: survey.title, i18n, ...logo };
  if (reasonCode) return { state: "closed", reasonCode, ...base };
  let invite = null;
  if (collector.type === "email") {
    if (!recipientToken) return { state: "closed", reasonCode: "closed_invite", ...base };
    invite = await Recipient.findOne({ collectorId: collector._id, token: recipientToken }).select("attributes status email contactId teamId codeUsedAt sessionNonce draftAnswers draftPageId startedAt").lean();
    if (!invite) return { state: "closed", reasonCode: "closed_invite_bad", ...base };
    if (invite.status === "completed") return { state: "closed", reasonCode: "closed_done", ...base };
    if (accessModeOf(collector) === "once" && invite.codeUsedAt) {
      const nonce = await readInviteSession(inviteSession, slug, recipientToken);
      if (!nonce || nonce !== invite.sessionNonce) return { state: "closed", reasonCode: "closed_code", ...base };
    }
  }
  const attributes = await attributesFromInvite(invite);
  const personalized = Object.keys(attributes).length
    ? applyAttributesToSurvey({
      title: survey.title,
      description: survey.description || "",
      theme: survey.theme,
      pages: survey.pages || [],
      i18n,
    }, attributes)
    : null;
  const needsPassword = Boolean(collector.password) && !(await unlockValid(unlockToken, slug));
  const branches = !needsPassword && surveyUsesBranches(survey) ? await activeBranches(survey.teamId) : [];
  return {
    state: needsPassword ? "password" : "open",
    ...base,
    title: personalized ? personalized.title : base.title,
    theme: personalized ? personalized.theme : base.theme,
    i18n: personalized ? personalized.i18n : base.i18n,
    survey: {
      id: String(survey._id),
      title: personalized ? personalized.title : survey.title,
      description: personalized ? personalized.description || "" : survey.description || "",
      theme: personalized ? personalized.theme : survey.theme,
      pages: personalized ? personalized.pages : survey.pages || [],
      variables: survey.variables || [],
      i18n: personalized ? personalized.i18n : i18n,
      ...logo,
    },
    recipientToken: collector.type === "email" ? recipientToken : "",
    attributes: plainAttributes(attributes),
    accessMode: collector.type === "email" ? accessModeOf(collector) : "",
    draft: collector.type === "email" ? inviteDraft(invite, accessModeOf(collector)) : null,
    captchaSiteKey: collector.type === "email" && turnstileConfigured() ? turnstileSiteKey() : "",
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

async function loadInvite(collector, token) {
  if (!token) return null;
  return Recipient.findOne({ collectorId: collector._id, token });
}

export async function markStarted(slug, token, { inviteSession = "", captchaCookie = "", answers = null, pageId = "" } = {}) {
  const loaded = await loadBySlug(slug);
  if (!loaded || loaded.collector.type !== "email" || !token) return { error: "Nie znaleziono zaproszenia", status: 404 };
  const invite = await loadInvite(loaded.collector, token);
  if (!invite) return { error: "Nie znaleziono zaproszenia", status: 404 };
  if (invite.status === "completed") return { error: "closed_done", status: 409 };
  const once = accessModeOf(loaded.collector) === "once";
  if (once && invite.codeUsedAt) {
    const nonce = await readInviteSession(inviteSession, slug, token);
    if (!nonce || nonce !== invite.sessionNonce) return { error: "closed_code", status: 403 };
    return { ok: true };
  }
  if (!(await captchaValid(captchaCookie, slug, token))) return { error: "Potwierdź, że nie jesteś automatem", status: 403 };
  const now = new Date();
  const patch = {};
  if (!invite.startedAt) patch.startedAt = now;
  if (["pending", "sent", "opened"].includes(invite.status)) patch.status = "started";
  let session = "";
  if (once) {
    const nonce = randomToken(24);
    patch.codeUsedAt = now;
    patch.sessionNonce = nonce;
    session = await signInviteSession({ slug, token, nonce });
  }
  const draft = cleanDraft(answers, pageId);
  if (!draft.error && answers && typeof answers === "object") {
    patch.draftAnswers = draft.answers;
    patch.draftPageId = draft.pageId;
    patch.draftUpdatedAt = now;
  }
  await Recipient.updateOne({ _id: invite._id, status: { $ne: "completed" } }, { $set: patch });
  return { ok: true, session };
}

export async function saveInviteDraft(slug, token, { inviteSession = "", captchaCookie = "", answers, pageId } = {}) {
  const loaded = await loadBySlug(slug);
  if (!loaded || loaded.collector.type !== "email" || !token) return { error: "Nie znaleziono zaproszenia", status: 404 };
  const state = await getPublicState(slug, { recipientToken: token, inviteSession });
  if (state.state === "closed") return { error: state.reasonCode, status: 403 };
  if (!(await captchaValid(captchaCookie, slug, token))) return { error: "Potwierdź, że nie jesteś automatem", status: 403 };
  const draft = cleanDraft(answers, pageId);
  if (draft.error) return { error: draft.error, status: 400 };
  await Recipient.updateOne(
    { collectorId: loaded.collector._id, token, status: { $ne: "completed" } },
    { $set: { draftAnswers: draft.answers, draftPageId: draft.pageId, draftUpdatedAt: new Date() } }
  );
  return { ok: true };
}

export async function submitResponse({ slug, recipientToken = "", unlockToken = "", inviteSession = "", captchaCookie = "", answers, path, startedAt, params, locale }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken, inviteSession });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };

  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  const { survey, collector } = loaded;
  const code = respondentLocale(survey, locale);
  const say = (key) => respondentText(survey, code, key);
  if (state.state === "closed") return { error: say(`chrome.${state.reasonCode}`), status: 403 };
  if (state.state === "password") return { error: say("chrome.password_required"), status: 401 };
  if (collector.type === "email" && !(await captchaValid(captchaCookie, slug, recipientToken))) {
    return { error: "Potwierdź, że nie jesteś automatem", status: 403 };
  }

  const directory = surveyUsesBranches(survey) ? await activeBranches(survey.teamId) : [];
  const answered = attachBranchOptions(survey, directory);
  const localized = localizedSurvey(answered, code).survey;
  let snapshot = {};
  if (collector.type === "email" && recipientToken) {
    const invite = await Recipient.findOne({ collectorId: collector._id, token: recipientToken }).select("attributes email contactId teamId").lean();
    snapshot = await attributesFromInvite(invite);
  }
  const personalized = Object.keys(snapshot).length ? applyAttributesToSurvey(localized, snapshot) : localized;
  const walked = walkSurvey(personalized, answers || {}, path, { params: params || {}, attributes: snapshot });
  if (!walked.ok) return { error: say(walked.error), status: 400 };

  const count = await SurveyResponse.countDocuments({ collectorId: collector._id });
  const reason = closureReason(survey, collector, count);
  if (reason) return { error: say(`chrome.${reason}`), status: 403 };

  const questions = new Map(listQuestions(personalized).map((question) => [question.id, question]));
  const stored = [];
  for (const id of walked.visibleIds || []) {
    const question = questions.get(id);
    if (!question || isContentBlock(question.type)) continue;
    const raw = answers?.[id] ?? null;
    if (question.type === "probe") {
      const clean = sanitizeProbeAnswer(raw, question.settings?.maxFollowups);
      if (!clean && question.required) return { error: say("chrome.fill_required"), status: 400 };
      if (!clean) continue;
      stored.push({
        questionId: id,
        type: question.type,
        title: question.title,
        value: clean,
        display: formatAnswer(question, clean),
        ...(probeNeedsAnalysis(question)
          ? { analysis: { status: "pending", transcript: "", summary: "", topics: [], error: "" } }
          : {}),
      });
      continue;
    }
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
    if (isFile(question.type)) {
      const clean = cleanFileAnswer(survey._id, question, raw);
      const provided = Array.isArray(raw) ? raw.length > 0 : raw != null && raw !== "";
      if (!clean && (question.required || provided)) return { error: say("chrome.file_missing"), status: 400 };
      if (!clean) continue;
      stored.push({
        questionId: id,
        type: question.type,
        title: question.title,
        value: clean,
        display: formatAnswer(question, clean),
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

  await Promise.all(
    stored
      .filter((item) => stripsPii(questions.get(item.questionId)))
      .map((item) => anonymizeAnswer(questions.get(item.questionId), item, code))
  );

  let recipient = null;
  if (collector.type === "email") {
    const completedAt = new Date();
    const previous = await Recipient.findOneAndUpdate(
      { collectorId: collector._id, token: recipientToken, status: { $ne: "completed" } },
      {
        $set: {
          status: "completed",
          completedAt,
          draftAnswers: null,
          draftPageId: "",
        },
      },
      { new: false }
    );
    if (!previous) return { error: say("chrome.closed_done"), status: 409 };
    const stamp = {};
    if (!previous.startedAt) stamp.startedAt = completedAt;
    if (accessModeOf(collector) === "once" && !previous.codeUsedAt) {
      stamp.codeUsedAt = completedAt;
      if (!previous.sessionNonce) stamp.sessionNonce = randomToken(24);
    }
    if (Object.keys(stamp).length) await Recipient.updateOne({ _id: previous._id }, { $set: stamp });
    recipient = previous;
    recipient.completedAt = completedAt;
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
      attributes: snapshot,
      answers: stored,
      params: captureQueryParams(params),
      path: walked.path,
      startedAt: started,
      completedAt,
      durationMs: Math.max(0, completedAt.getTime() - started.getTime()),
      locale: code,
      status: "completed",
    });
    if (stored.some((item) => item.analysis?.status === "pending" || item.piiStatus === "pending")) {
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
      await Recipient.updateOne({ _id: recipient._id }, { status: recipient.status === "completed" ? "started" : recipient.status, completedAt: null });
    }
    throw error;
  }
  return { ok: true };
}

export async function preparePublicMedia({ slug, recipientToken = "", unlockToken = "", inviteSession = "", questionId, contentType, size, durationMs, locale, readBody }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken, inviteSession });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };
  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  const code = respondentLocale(loaded.survey, locale);
  const say = (key) => respondentText(loaded.survey, code, key);
  if (state.state === "closed") return { error: say(`chrome.${state.reasonCode}`), status: 403 };
  if (state.state === "password") return { error: say("chrome.password_required"), status: 401 };
  const stored = await storeMediaUpload({
    survey: state.survey,
    teamId: loaded.survey.teamId,
    questionId,
    contentType,
    size,
    durationMs,
    readBody,
  });
  if (stored.error) return { error: say(stored.error), status: stored.status || 400 };
  return stored;
}

export async function preparePublicFile({ slug, recipientToken = "", unlockToken = "", inviteSession = "", questionId, name, contentType, size, locale, readBody }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken, inviteSession });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };
  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  const code = respondentLocale(loaded.survey, locale);
  const say = (key) => respondentText(loaded.survey, code, key);
  if (state.state === "closed") return { error: say(`chrome.${state.reasonCode}`), status: 403 };
  if (state.state === "password") return { error: say("chrome.password_required"), status: 401 };
  const stored = await storeFileUpload({
    survey: state.survey,
    teamId: loaded.survey.teamId,
    questionId,
    name,
    contentType,
    size,
    readBody,
  });
  if (stored.error) return { error: say(stored.error), status: stored.status || 400 };
  return stored;
}

function addUsage(total, usage) {
  return {
    tokens: total.tokens + (usage?.tokens || 0),
    promptTokens: total.promptTokens + (usage?.promptTokens || 0),
    completionTokens: total.completionTokens + (usage?.completionTokens || 0),
  };
}

function surveyBundle(survey) {
  if (survey?.i18n?.messages && typeof survey.i18n.messages === "object") return survey.i18n;
  return publicBundle(survey, survey?.i18n);
}

async function probeContext(survey, answers, questionId, language) {
  const lines = [];
  for (const question of listQuestions(survey)) {
    if (question.id === questionId || isContentBlock(question.type)) continue;
    let text = formatAnswer(question, answers?.[question.id]).trim().slice(0, 1000);
    if (!text) continue;
    if (stripsPii(question)) {
      try {
        text = await anonymizeText(text, language);
      } catch {
        continue;
      }
    }
    lines.push(`${question.title}: ${text}`);
    if (lines.join("\n").length > 8000) break;
  }
  return lines.join("\n").slice(0, 8000);
}

async function runProbe({ survey, teamId, surveyId, questionId, turns, answers, locale, attributes = null }) {
  const code = respondentLocale(survey, locale);
  const say = (key) => respondentText(survey, code, key);
  const directory = surveyUsesBranches(survey) ? await activeBranches(survey.teamId || teamId) : [];
  const localized = localizedSurvey(attachBranchOptions({ ...survey, i18n: surveyBundle(survey) }, directory), code).survey;
  const prepared = attributes && Object.keys(attributes).length ? applyAttributesToSurvey(localized, attributes) : localized;
  const question = listQuestions(prepared).find((item) => item.id === String(questionId || ""));
  if (!question || question.type !== "probe") return { error: say("chrome.probe_failed"), status: 404 };
  const max = clampFollowups(question.settings?.maxFollowups);
  const cleanTurns = cleanProbeTurns(turns, max);
  if (!cleanTurns.length || cleanTurns[cleanTurns.length - 1].role !== "respondent") {
    return { error: say("chrome.fill_required"), status: 400 };
  }
  const agentCount = cleanTurns.filter((turn) => turn.role === "agent").length;
  const language = languageEnglish(code);
  const quota = await tokenQuota(teamId || survey.teamId);
  if (quota.reached) return { error: say("chrome.probe_failed"), status: 403 };
  let usage = { tokens: 0, promptTokens: 0, completionTokens: 0 };
  let modelTurns = cleanTurns;
  if (stripsPii(question)) {
    try {
      modelTurns = await anonymizeTurns(cleanTurns, code);
    } catch (error) {
      console.error("Dane osobowe:", String(error?.message || error).slice(0, 200));
      return { error: say("chrome.probe_failed"), status: 503 };
    }
  }
  try {
    let followUp = "";
    if (agentCount < max) {
      const generated = await probeFollowUp({
        prompt: probePrompt(question.settings),
        title: question.title,
        description: question.description,
        context: await probeContext(prepared, answers, question.id, code),
        turns: modelTurns,
        language,
        remaining: max - agentCount,
      });
      usage = addUsage(usage, generated.usage);
      followUp = generated.followUp;
    }
    if (followUp) return { followUp, summary: "", done: false };
    const summary = await probeSummary({ title: question.title, turns: modelTurns, language });
    usage = addUsage(usage, summary.usage);
    return { followUp: "", summary: summary.summary, done: true };
  } finally {
    if (usage.tokens) {
      await recordUsage({
        teamId: teamId || survey.teamId,
        surveyId: surveyId || survey.id,
        tokens: usage.tokens,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
      });
    }
  }
}

export async function probePublic({ slug, recipientToken = "", unlockToken = "", inviteSession = "", questionId, turns, answers, locale }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken, inviteSession });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };
  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  const code = respondentLocale(loaded.survey, locale);
  const say = (key) => respondentText(loaded.survey, code, key);
  if (state.state === "closed") return { error: say(`chrome.${state.reasonCode}`), status: 403 };
  if (state.state === "password") return { error: say("chrome.password_required"), status: 401 };
  const invite = loaded.collector.type === "email" && recipientToken
    ? await Recipient.findOne({ collectorId: loaded.collector._id, token: recipientToken }).select("attributes email contactId teamId").lean()
    : null;
  return runProbe({
    survey: loaded.survey,
    teamId: loaded.survey.teamId,
    surveyId: loaded.survey._id,
    questionId,
    turns,
    answers,
    locale: code,
    attributes: await attributesFromInvite(invite),
  });
}

export async function probePreview({ token, questionId, turns, answers, locale }) {
  const preview = await resolvePreview(token);
  if (!preview) return { error: "Nie znaleziono podglądu", status: 404 };
  return runProbe({
    survey: preview.survey,
    teamId: preview.teamId,
    surveyId: preview.survey?.id,
    questionId,
    turns,
    answers,
    locale,
  });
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
