import { timingSafeEqual } from "crypto";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { formatAnswer, listQuestions, visibleQuestionIds, walkSurvey } from "@/lib/logic";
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
  if (!survey.pages?.length || !survey.pages.some((page) => page.questions?.length)) return "Ta ankieta nie ma pytań.";
  if (survey.status === "draft") return "Ta ankieta nie jest jeszcze otwarta.";
  if (survey.status === "closed") return "Ta ankieta jest zamknięta.";
  if (collector.status !== "active") return "To zbieranie odpowiedzi jest wyłączone.";
  if (collector.closeAt && new Date(collector.closeAt) < new Date()) return "Minął termin zbierania odpowiedzi.";
  if (collector.responseLimit && responseCount >= collector.responseLimit) return "Osiągnięto limit odpowiedzi.";
  return "";
}

export async function getPublicState(slug, { recipientToken = "", unlockToken = "" } = {}) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return { state: "missing" };
  const { collector, survey } = loaded;
  const count = await SurveyResponse.countDocuments({ collectorId: collector._id });
  const reason = closureReason(survey, collector, count);
  const logo = logoMeta(survey);
  const base = { theme: survey.theme, title: survey.title, hasLogo: logo.hasLogo, logoVersion: logo.logoVersion };
  if (reason) return { state: "closed", reason, ...base };
  if (collector.type === "email") {
    if (!recipientToken) {
      return { state: "closed", reason: "Otwórz ankietę z osobistego linku z zaproszenia.", ...base };
    }
    const recipient = await Recipient.findOne({ collectorId: collector._id, token: recipientToken }).lean();
    if (!recipient) return { state: "closed", reason: "Ten link zaproszenia jest nieprawidłowy.", ...base };
    if (recipient.status === "completed") return { state: "closed", reason: "Ta ankieta została już wypełniona.", ...base };
  }
  const needsPassword = Boolean(collector.password) && !(await unlockValid(unlockToken, slug));
  return {
    state: needsPassword ? "password" : "open",
    ...base,
    survey: {
      id: String(survey._id),
      title: survey.title,
      description: survey.description || "",
      theme: survey.theme,
      pages: survey.pages || [],
      hasLogo: logo.hasLogo,
      logoVersion: logo.logoVersion,
    },
    recipientToken: collector.type === "email" ? recipientToken : "",
  };
}

export async function checkCollectorPassword(slug, password) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return { error: "Nie znaleziono ankiety", status: 404 };
  if (!loaded.collector.password) return { ok: true };
  if (!sameText(password || "", loaded.collector.password)) return { error: "Nieprawidłowe hasło", status: 401 };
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

export async function submitResponse({ slug, recipientToken = "", unlockToken = "", answers, path, startedAt, params }) {
  const state = await getPublicState(slug, { recipientToken, unlockToken });
  if (state.state === "missing") return { error: "Nie znaleziono ankiety", status: 404 };
  if (state.state === "closed") return { error: state.reason, status: 403 };
  if (state.state === "password") return { error: "Podaj hasło dostępu", status: 401 };

  const loaded = await loadBySlug(slug);
  const { survey, collector } = loaded;
  const walked = walkSurvey(survey, answers || {}, path);
  if (!walked.ok) return { error: walked.error, status: 400 };

  const count = await SurveyResponse.countDocuments({ collectorId: collector._id });
  const reason = closureReason(survey, collector, count);
  if (reason) return { error: reason, status: 403 };

  const questions = new Map(listQuestions(survey).map((question) => [question.id, question]));
  const stored = visibleQuestionIds(survey, walked.path).map((id) => {
    const question = questions.get(id);
    const raw = answers?.[id] ?? null;
    const value = typeof raw === "string" ? raw.slice(0, 5000) : raw;
    return {
      questionId: id,
      type: question.type,
      title: question.title,
      value,
      display: formatAnswer(question, value),
    };
  });

  let recipient = null;
  if (collector.type === "email") {
    recipient = await Recipient.findOneAndUpdate(
      { collectorId: collector._id, token: recipientToken, status: { $ne: "completed" } },
      { status: "completed", completedAt: new Date() },
      { new: true }
    );
    if (!recipient) return { error: "Ta ankieta została już wypełniona.", status: 409 };
  }

  const completedAt = new Date();
  const start = new Date(startedAt);
  const started = Number.isNaN(start.getTime()) || start > completedAt ? completedAt : start;
  try {
    await SurveyResponse.create({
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
      status: "completed",
    });
  } catch (error) {
    if (recipient) {
      await Recipient.updateOne({ _id: recipient._id }, { status: "opened", completedAt: null });
    }
    throw error;
  }
  return { ok: true };
}

export async function publicTheme(slug) {
  const loaded = await loadBySlug(slug);
  if (!loaded) return null;
  const logo = logoMeta(loaded.survey);
  return { title: loaded.survey.title, theme: loaded.survey.theme, hasLogo: logo.hasLogo, logoVersion: logo.logoVersion };
}

export function collectorUrl(slug) {
  return `${appUrl()}/a/${slug}`;
}
