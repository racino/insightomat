import { scoreRecording, transcribeRecording } from "@/lib/ai";
import { normalizeProbeSettings, probeTranscript } from "@/lib/probe";
import { aiValue, anonymizeAnswer } from "@/lib/pii";
import { teamTopicLists, topicsForSettings } from "@/lib/topicLists";
import { connectDb } from "@/lib/db";
import {
  MEDIA_MAX_BYTES,
  MEDIA_MIN_MS,
  isRecording,
  isRecordingKey,
  normalizeRecordingSettings,
  recordingContentType,
  recordingMaxMs,
  recordingObjectKey,
} from "@/lib/recording";
import { getR2Object, putR2Object, r2Configured } from "@/lib/r2";
import { recordUsage, tokenQuota } from "@/lib/usage";
import { Survey, SurveyResponse } from "@/models";

const PROCESS_LIMIT = 25 * 1024 * 1024;

function findQuestion(survey, questionId) {
  for (const page of survey?.pages || []) {
    for (const question of page.questions || []) {
      if (question.id === questionId) return question;
    }
  }
  return null;
}

function addUsage(left, right) {
  return {
    tokens: (left?.tokens || 0) + (right?.tokens || 0),
    promptTokens: (left?.promptTokens || 0) + (right?.promptTokens || 0),
    completionTokens: (left?.completionTokens || 0) + (right?.completionTokens || 0),
  };
}

function safeMediaError(error, probe = false) {
  const message = String(error?.message || "");
  if (message.includes("OPENAI_API_KEY") || message.includes("klucz")) return "Brak klucza AI";
  if (message.includes("za duże")) return "Nagranie jest za duże";
  if (message.includes("danych osobowych")) return "Nie udało się usunąć danych osobowych";
  if (message.includes("R2") || message.includes("odczytać pliku")) return "Nie udało się odczytać nagrania";
  return probe ? "Nie udało się przeanalizować odpowiedzi" : "Nie udało się przetworzyć nagrania";
}

export async function storeMediaUpload({ survey, teamId, questionId, contentType, size, durationMs, readBody }) {
  if (!r2Configured()) return { error: "chrome.media_failed", status: 500 };
  const question = findQuestion(survey, String(questionId || ""));
  if (!question || !isRecording(question.type)) return { error: "chrome.media_missing", status: 400 };
  const type = recordingContentType(question.type, contentType);
  if (!type) return { error: "chrome.media_failed", status: 400 };
  const declared = Number(size);
  if (!Number.isFinite(declared) || declared < 1 || declared > MEDIA_MAX_BYTES) return { error: "chrome.media_too_big", status: 400 };
  const duration = Number(durationMs);
  const max = recordingMaxMs(question) + 2000;
  if (!Number.isFinite(duration) || duration < MEDIA_MIN_MS || duration > max) return { error: "chrome.media_short", status: 400 };
  const key = recordingObjectKey(survey.id, type);
  if (!key) return { error: "chrome.media_failed", status: 500 };
  let body;
  try {
    body = Buffer.from(await readBody());
  } catch {
    return { error: "chrome.media_failed", status: 400 };
  }
  if (!body.length || body.length > MEDIA_MAX_BYTES) return { error: "chrome.media_too_big", status: 400 };
  try {
    await putR2Object({ key, body, contentType: type });
    await recordUsage({
      teamId: teamId || survey.teamId,
      surveyId: survey.id || survey._id,
      storageBytes: body.length,
    });
    return { key, contentType: type, size: body.length };
  } catch (error) {
    console.error("Nagranie:", String(error?.message || error).slice(0, 300));
    return { error: "chrome.media_failed", status: 500 };
  }
}

async function analyzeProbe(response, survey, answer, lists) {
  const question = findQuestion(survey, answer.questionId);
  if (!question || question.type !== "probe") throw new Error("Nie udało się przeanalizować odpowiedzi");
  if (!process.env.OPENAI_API_KEY) throw new Error("Brak klucza OPENAI_API_KEY");
  const settings = normalizeProbeSettings(question.settings);
  const topicList = settings.topicsEnabled ? topicsForSettings(question.settings, lists) : [];
  const value = aiValue(question, answer);
  if (value == null) throw new Error("Brak wersji bez danych osobowych");
  const transcript = probeTranscript(value);
  let topics = [];
  if (topicList.length && transcript) {
    if ((await tokenQuota(response.teamId)).reached) throw new Error("Nie udało się przeanalizować odpowiedzi");
    const scored = await scoreRecording({ transcript, wantSummary: false, topics: topicList });
    topics = scored.topics;
    await recordUsage({
      teamId: response.teamId,
      surveyId: response.surveyId,
      tokens: scored.usage?.tokens,
      promptTokens: scored.usage?.promptTokens,
      completionTokens: scored.usage?.completionTokens,
    });
  }
  answer.analysis = {
    status: "ready",
    transcript: "",
    summary: "",
    topics,
    error: "",
  };
}

async function analyzeAnswer(response, survey, answer, lists) {
  const question = findQuestion(survey, answer.questionId);
  const value = answer.value || {};
  if (!question || !isRecording(question.type) || !isRecordingKey(survey._id, value.key)) {
    throw new Error("Nie udało się przetworzyć nagrania");
  }
  if (!process.env.OPENAI_API_KEY) throw new Error("Brak klucza OPENAI_API_KEY");
  if ((await tokenQuota(response.teamId)).reached) throw new Error("Nie udało się przetworzyć nagrania");
  const file = await getR2Object(value.key);
  if (file.body.length > PROCESS_LIMIT) throw new Error("Nagranie jest za duże");
  const filename = String(value.key).split("/").pop();
  const transcribed = await transcribeRecording({
    body: file.body,
    filename,
    contentType: value.contentType || file.contentType,
  });
  const settings = normalizeRecordingSettings(question.settings);
  let summary = "";
  let topics = [];
  let usage = transcribed.usage;
  const topicList = settings.topicsEnabled ? topicsForSettings(question.settings, lists) : [];
  if ((settings.summary || topicList.length) && transcribed.text) {
    const scored = await scoreRecording({
      transcript: transcribed.text,
      wantSummary: settings.summary,
      topics: topicList,
    });
    summary = settings.summary ? scored.summary : "";
    topics = topicList.length ? scored.topics : [];
    usage = addUsage(usage, scored.usage);
  }
  answer.analysis = {
    status: "ready",
    transcript: transcribed.text,
    summary,
    topics,
    error: "",
  };
  await recordUsage({
    teamId: response.teamId,
    surveyId: response.surveyId,
    tokens: usage?.tokens,
    promptTokens: usage?.promptTokens,
    completionTokens: usage?.completionTokens,
  });
}

export async function processResponseMedia(responseId) {
  await connectDb();
  const response = await SurveyResponse.findById(responseId);
  if (!response) return;
  const survey = await Survey.findById(response.surveyId).lean();
  if (!survey) return;
  const lists = await teamTopicLists(response.teamId);
  const retries = (response.answers || []).filter((answer) => answer?.piiStatus === "pending");
  if (retries.length) {
    await Promise.all(retries.map((answer) => anonymizeAnswer(findQuestion(survey, answer.questionId) || { type: answer.type }, answer, response.locale)));
    response.markModified("answers");
    await response.save();
  }
  for (const answer of response.answers || []) {
    if (answer?.analysis?.status !== "pending") continue;
    const probe = answer.type === "probe";
    try {
      if (probe) await analyzeProbe(response, survey, answer, lists);
      else await analyzeAnswer(response, survey, answer, lists);
    } catch (error) {
      console.error(probe ? "Pogłębienie:" : "Nagranie:", String(error?.message || error).slice(0, 300));
      answer.analysis = {
        status: "failed",
        transcript: "",
        summary: "",
        topics: [],
        error: safeMediaError(error, probe),
      };
    }
    response.markModified("answers");
    await response.save();
  }
}
