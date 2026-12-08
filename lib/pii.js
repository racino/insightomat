export const PII_TYPES = new Set(["short_text", "long_text", "probe"]);

const TIMEOUT_MS = 5000;

export function stripsPii(question) {
  return PII_TYPES.has(question?.type) && Boolean(question?.settings?.stripPii);
}

export function piiLanguage(locale) {
  return String(locale || "").toLowerCase().startsWith("en") ? "en" : "pl";
}

export function piiConfigured() {
  return Boolean(process.env.PRESIDIO_URL);
}

export async function anonymizeText(text, language = "pl", { fetcher = fetch } = {}) {
  const source = String(text ?? "");
  if (!source.trim()) return source;
  const base = String(process.env.PRESIDIO_URL || "").replace(/\/+$/, "");
  if (!base) throw new Error("PRESIDIO_URL is not set");
  const headers = { "Content-Type": "application/json" };
  if (process.env.PRESIDIO_TOKEN) headers.Authorization = `Bearer ${process.env.PRESIDIO_TOKEN}`;
  const response = await fetcher(`${base}/anonymize`, {
    method: "POST",
    headers,
    body: JSON.stringify({ text: source, language: piiLanguage(language) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Presidio ${response.status}`);
  const data = await response.json();
  if (typeof data?.text !== "string") throw new Error("Presidio returned no text");
  return data.text;
}

export async function anonymizeTurns(turns, language, options) {
  return Promise.all(
    (Array.isArray(turns) ? turns : []).map(async (turn) => ({ ...turn, text: await anonymizeText(turn.text, language, options) }))
  );
}

export async function anonymizeValue(question, value, language, options) {
  if (value == null) return value;
  if (question?.type === "probe") {
    if (typeof value !== "object" || Array.isArray(value)) return value;
    const [turns, summary] = await Promise.all([
      anonymizeTurns(value.turns, language, options),
      anonymizeText(value.summary || "", language, options),
    ]);
    return { ...value, turns, summary };
  }
  return typeof value === "string" ? anonymizeText(value, language, options) : value;
}

export async function anonymizeAnswer(question, answer, language, options) {
  try {
    answer.anonymized = await anonymizeValue(question, answer.value, language, options);
    answer.piiStatus = "ready";
  } catch (error) {
    console.error("Dane osobowe:", String(error?.message || error).slice(0, 200));
    answer.anonymized = null;
    answer.piiStatus = answer.piiStatus === "pending" ? "failed" : "pending";
  }
  return answer;
}

export function guardsPii(question, answer) {
  return Boolean(answer?.piiStatus) || stripsPii(question);
}

export function aiValue(question, answer) {
  if (!answer) return null;
  if (!guardsPii(question, answer)) return answer.value;
  return answer.piiStatus === "ready" ? answer.anonymized : null;
}

export function anonymizedOnly(question, answer) {
  if (!answer || !guardsPii(question, answer)) return answer;
  const { anonymized, piiStatus, ...rest } = answer;
  return { ...rest, value: aiValue(question, answer), display: "" };
}

export function modelView(survey, rows) {
  const questions = new Map();
  const pages = (survey?.pages || []).map((page) => ({
    ...page,
    questions: (page.questions || []).map((question) => {
      questions.set(question.id, question);
      if (!question.settings?.stripPii) return question;
      const { stripPii, ...settings } = question.settings;
      return { ...question, settings };
    }),
  }));
  return {
    survey: { ...survey, pages },
    rows: (rows || []).map((row) => ({
      ...row,
      answers: (row.answers || []).map((answer) => anonymizedOnly(questions.get(answer?.questionId), answer)),
    })),
  };
}
