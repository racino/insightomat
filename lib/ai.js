import OpenAI, { toFile } from "openai";
import { acceptMapping, fillMapping, heuristicMapping } from "@/lib/branchList";
import { DUMMY_POOL_SIZE, DUMMY_MIN_POOL, OPEN_ANSWER_TYPES } from "@/lib/dummy";
import { languageEnglish } from "@/lib/i18n";
import { QUESTION_TYPES } from "@/lib/labels";
import { normalizeLocale } from "@/lib/locale";
import { normalizeSurvey } from "@/lib/shape";
import { clampText, hexColor } from "@/lib/text";
import { surveyBriefMessage } from "@/lib/brief";
import { buttonInk } from "@/lib/theme";

const TYPES = QUESTION_TYPES.map((item) => item.id).join(", ");

function copyLanguage(locale = "en") {
  const lang = normalizeLocale(locale) === "pl" ? "Polish" : "English";
  return `Write all survey copy in the JSON in ${lang}. Do not mix languages.`;
}

function client() {
  if (!process.env.OPENAI_API_KEY) throw new Error("AI missing OPENAI_API_KEY");
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

function modelName() {
  return process.env.OPENAI_MODEL || "gpt-4o-mini";
}

function importantModelName() {
  return process.env.OPENAI_MODEL_IMPORTANT || modelName();
}

function explainAiError(error) {
  const message = String(error?.message || "");
  if (message.includes("OPENAI_API_KEY")) throw error;
  console.error("OpenAI:", error?.status || "", message.replace(/sk-[A-Za-z0-9_-]+/g, "sk-***").slice(0, 400));
  if (error?.status === 401) throw new Error("AI API key was rejected");
  if (/model .* (not found|does not exist)|invalid model/i.test(message)) {
    throw new Error("AI model is not available");
  }
  throw new Error("AI could not complete the request");
}

function sampling(model) {
  if (!/^(gpt-[56]|o\d)/.test(model)) return { temperature: 0.4 };
  const effort = /astra|sol/.test(model) ? "low" : "none";
  return { reasoning_effort: effort };
}

function readUsage(response) {
  const usage = response?.usage || {};
  const promptTokens = Number(usage.prompt_tokens || usage.input_tokens || 0) || 0;
  const completionTokens = Number(usage.completion_tokens || usage.output_tokens || 0) || 0;
  const tokens = Number(usage.total_tokens || promptTokens + completionTokens) || 0;
  return { tokens, promptTokens, completionTokens };
}

async function complete(messages, maxTokens, model = modelName()) {
  let response;
  try {
    response = await client().chat.completions.create({
      model,
      max_completion_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages,
      ...sampling(model),
    });
  } catch (error) {
    explainAiError(error);
  }
  const text = response.choices?.[0]?.message?.content || "";
  const usage = readUsage(response);
  if (!text.trim()) throw new Error("AI returned no content");
  try {
    return { data: JSON.parse(text), usage };
  } catch {
    throw new Error("AI returned invalid JSON");
  }
}

export async function chatMessage({ messages, tools, maxTokens = 1400 }) {
  const model = modelName();
  let response;
  try {
    response = await client().chat.completions.create({
      model,
      max_completion_tokens: maxTokens,
      messages,
      ...(tools?.length ? { tools } : {}),
      ...sampling(model),
    });
  } catch (error) {
    explainAiError(error);
  }
  const message = response.choices?.[0]?.message;
  if (!message) throw new Error("AI returned no content");
  return { message, usage: readUsage(response) };
}

export async function generateSurveyDraft({ prompt = "", material = "", locale = "en" } = {}) {
  const text = surveyBriefMessage({ prompt, material });
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content: `You are a researcher building surveys. Return JSON {"title":"","description":"","pages":[{"id":"p1","title":"","description":"","questions":[{"id":"q1","type":"single","title":"","description":"","required":true,"options":[{"id":"q1a","label":""}],"rows":[],"columns":[],"settings":{}}]}]}. Allowed type values: ${TYPES}. For single, multi, dropdown, and ranking provide 2 to 7 options. For maxdiff provide 6 to 12 options and settings.perSet from 3 to 5. For matrix provide rows and columns. For rating set settings.max from 3 to 10. For branch leave options, rows, and columns empty: branch picks from the company directory. Use probe only when the request explicitly asks for follow-up questions or AI probing. Then leave options, rows, and columns empty, set settings.maxFollowups from 1 to 8, and leave settings.prompt empty. Do not use audio or video unless the request explicitly asks for voice or video recording. Then leave options, rows, and columns empty and set settings to maxDurationSec 120, transcript true, summary false, topicsEnabled false, and topics to an empty array. Do not use file unless the request explicitly asks for file upload. Then leave options, rows, and columns empty and set settings.extensions to an empty array, maxMb 5, and maxFiles 1. Do not use html unless the request explicitly asks for custom code. Then put that code in settings.html, settings.css, and settings.js, leave options, rows, and columns empty, and set required to false. The first question on the first page is type text: title equals the survey title and description equals the survey description. It is not a question; both fields are optional and may appear separately. Set required to false and leave options, rows, and columns empty. Use further text blocks for section headings. Do not add display conditions or jumps. Build 1 to 4 pages for the research goal. When the message includes material, base the survey on it and do not invent a conflicting goal. ${copyLanguage(locale)}`,
      },
      { role: "user", content: text },
    ],
    32000,
    importantModelName()
  );
  const normalized = normalizeSurvey({ ...(parsed.survey || parsed), status: "open" });
  if (!normalized.ok) throw new Error(normalized.error || "AI returned an invalid survey");
  return { survey: normalized.survey, usage };
}

export async function improveQuestion(question, locale = "en") {
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content: `Improve one survey question. Return JSON {"title":"","description":"","options":[{"label":""}]}. Be concrete and neutral. If the type does not use options, return an empty options array. For maxdiff return 6 to 12 items in options. ${copyLanguage(locale)}`,
      },
      { role: "user", content: JSON.stringify({ type: question?.type, title: question?.title, description: question?.description, options: question?.options || [] }) },
    ],
    800
  );
  const title = String(parsed.title || "").trim();
  if (!title) throw new Error("AI did not suggest question text");
  const options = Array.isArray(parsed.options)
    ? parsed.options
        .map((item) => String(item?.label || item || "").trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];
  return {
    suggestion: {
      title: title.slice(0, 500),
      description: String(parsed.description || "").trim().slice(0, 1000),
      options,
    },
    usage,
  };
}

function luminance(hex) {
  const color = hex.slice(1);
  const red = parseInt(color.slice(0, 2), 16);
  const green = parseInt(color.slice(2, 4), 16);
  const blue = parseInt(color.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000;
}

function paletteColor(value) {
  const raw = String(value || "").trim();
  const color = hexColor(raw.startsWith("#") ? raw : `#${raw}`, "");
  if (!color) throw new Error("AI returned an invalid color");
  return color.toLowerCase();
}

function readableText(text, background, card) {
  const weak = (against) => Math.abs(luminance(text) - luminance(against)) < 80;
  if (weak(background) || weak(card)) return buttonInk(background);
  return text;
}

export async function colorsFromLogo({ bytes, contentType }) {
  const mime = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(contentType) ? contentType : "image/png";
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content:
          'Pick a survey palette from the attached logo. Return JSON {"primary":"#112233","background":"#f4f7f8","text":"#14212b","card":"#ffffff"}. primary is the strongest brand color suitable for buttons. background is the page background, card is the card surface, text must be readable on background and card. Colors only as #rrggbb.',
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Read colors from this logo." },
          { type: "image_url", image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` } },
        ],
      },
    ],
    300
  );
  const background = paletteColor(parsed.background);
  const card = paletteColor(parsed.card);
  return {
    colors: {
      primary: paletteColor(parsed.primary),
      background,
      text: readableText(paletteColor(parsed.text), background, card),
      card,
    },
    usage,
  };
}

export async function summarizeResults(payload, locale = "en") {
  const lang = normalizeLocale(locale) === "pl" ? "Polish" : "English";
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content: `You are a research analyst. Return JSON {"text":""}. Write 2 to 4 short paragraphs in ${lang}. Use only numbers from the data. Do not invent respondents or quotes outside the samples. If there are few responses, say so plainly. Do not mix languages.`,
      },
      { role: "user", content: JSON.stringify(payload).slice(0, 24000) },
    ],
    900
  );
  const text = String(parsed.text || "").trim();
  if (!text) throw new Error("AI did not prepare a summary");
  return { text: text.slice(0, 4000), usage };
}

export async function transcribeRecording({ body, filename, contentType }) {
  const file = await toFile(body, filename || "nagranie.webm", { type: contentType || "application/octet-stream" });
  const model = process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe";
  let response;
  try {
    response = await client().audio.transcriptions.create({ file, model });
  } catch (error) {
    explainAiError(error);
  }
  return { text: String(response?.text || "").trim().slice(0, 20000), usage: readUsage(response) };
}

export async function scoreRecording({ transcript, wantSummary, topics, locale = "en" }) {
  const lang = normalizeLocale(locale) === "pl" ? "Polish" : "English";
  const payload = {
    transcript: String(transcript || "").slice(0, 12000),
    summary: Boolean(wantSummary),
    topics: (topics || []).map((topic) => ({ id: topic.id, name: topic.name, description: topic.description || "" })),
  };
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Analyze survey answer text. Return JSON {"summary":"","topics":[{"id":"","score":0,"mentioned":false}]}. summary is 1 to 3 sentences in ${lang} only when summary in the payload is true, otherwise an empty string. For each topic in the list set mentioned to true only when the respondent talks about it. score is sentiment from -1 to 1 with one decimal: -1 clearly negative, 0 neutral, 1 clearly positive. When mentioned is false, set score to 0. Do not add topics outside the list or facts outside the text. Do not mix languages.`,
      },
      { role: "user", content: JSON.stringify(payload) },
    ],
    900
  );
  const summary = wantSummary ? clampText(data.summary, 2000) : "";
  const rawTopics = Array.isArray(data.topics) ? data.topics : [];
  const scored = (topics || []).map((topic) => {
    const match = rawTopics.find((item) => String(item?.id || "") === topic.id) || rawTopics.find((item) => clampText(item?.name, 80) === topic.name);
    const mentioned = Boolean(match?.mentioned);
    let score = Number(match?.score);
    if (!Number.isFinite(score)) score = 0;
    score = Math.max(-1, Math.min(1, Math.round(score * 10) / 10));
    return { id: topic.id, name: topic.name, score: mentioned ? score : 0, mentioned };
  });
  return { summary, topics: scored, usage };
}

export async function suggestBranchColumns({ headers, samples }) {
  const heuristic = heuristicMapping(headers);
  const payload = {
    headers,
    samples: (samples || []).slice(0, 8).map((row) => {
      const next = {};
      for (const header of headers) next[header] = String(row?.[header] ?? "").slice(0, 80);
      return next;
    }),
  };
  try {
    const { data, usage } = await complete(
      [
        {
          role: "system",
          content:
            'Map columns in a CSV of store branches. Return JSON {"name":"","street":"","postalCode":"","city":"","latitude":"","longitude":""}. Each value is an exact header from the list or an empty string. Use each column at most once. name is the store or branch name. street is the street address. postalCode is the postal code. city is the city. latitude and longitude are geographic coordinates. Do not invent headers.',
        },
        { role: "user", content: JSON.stringify(payload) },
      ],
      400
    );
    return { mapping: fillMapping(acceptMapping(data, headers), heuristic), source: "ai", usage };
  } catch {
    return { mapping: heuristic, source: "heuristic", usage: null };
  }
}

function translationRows(data) {
  if (Array.isArray(data?.items)) return data.items;
  if (data?.items && typeof data.items === "object") {
    return Object.entries(data.items).map(([key, text]) => ({ key, text }));
  }
  return [];
}

export async function translateStrings({ sourceLang, targetLang, items }) {
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Translate survey strings from ${languageEnglish(sourceLang)} to ${languageEnglish(targetLang)}. Return JSON {"items":[{"key":"","text":""}]} with exactly the same keys. Keep placeholders {page}, {total}, {min}, {max}, and {current}. Keep double-brace placeholders unchanged, for example {{q:…}}, {{v:…}}, and {{key}}. Do not add comments. Do not leave text empty.`,
      },
      { role: "user", content: JSON.stringify({ items: items.map((item) => ({ key: item.key, text: item.text })) }) },
    ],
    4500
  );
  const byKey = new Map();
  for (const row of translationRows(data)) {
    const key = String(row?.key || "");
    const text = String(row?.text || "").trim();
    if (key && text) byKey.set(key, text);
  }
  const texts = {};
  for (const item of items) {
    if (byKey.has(item.key)) texts[item.key] = byKey.get(item.key);
  }
  return { texts, usage };
}

function mailingShape(locale = "en") {
  const lang = normalizeLocale(locale) === "pl" ? "Polish" : "English";
  return `Return JSON {"subject":"","html":""}. subject is the email subject, at most 120 characters. html is an email fragment: tables and inline styles, up to 600px wide, without scripts, iframes, or external stylesheets. Keep {{ankieta}} and other double-brace placeholders such as {{name}}. Images only with https URLs you are confident about. Do not invent src values. Write the email in ${lang}. Do not mix languages.`;
}

function mailingDraft(data, usage) {
  return {
    subject: String(data?.subject || "").trim(),
    html: String(data?.html || "").trim(),
    usage,
  };
}

export async function reviseMailing({ subject, html, instruction, locale = "en" }) {
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `You edit a survey invitation email draft. ${mailingShape(locale)} Return the full HTML after changes, not a diff. Keep anything the instruction does not ask to change.`,
      },
      {
        role: "user",
        content: JSON.stringify({
          subject: String(subject || "").slice(0, 200),
          html: String(html || "").slice(0, 100000),
          instruction: String(instruction || "").slice(0, 2000),
        }),
      },
    ],
    16000
  );
  const draft = mailingDraft(data, usage);
  if (!draft.html) throw new Error("AI did not prepare mailing content");
  return draft;
}

export async function mailingFromImage({ bytes, contentType, locale = "en" }) {
  const mime = ["image/png", "image/jpeg", "image/webp"].includes(contentType) ? contentType : "image/png";
  const buttonExample = normalizeLocale(locale) === "pl" ? "Wypełnij ankietę" : "Fill in the survey";
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `From a screenshot build one survey invitation email. Recreate layout, colors, and copy. An email without a survey link is useless: always include a visible button or <a href="{{link}}"> link with a clear label, for example ${buttonExample}. Add it even when the screenshot has no button. The {{pierwsze_pytanie}} placeholder alone does not replace that link. ${mailingShape(locale)}`,
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Build the email HTML from this screenshot." },
          { type: "image_url", image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` } },
        ],
      },
    ],
    16000
  );
  const draft = mailingDraft(data, usage);
  if (!draft.html) throw new Error("AI did not prepare mailing content");
  return draft;
}

export async function probeFollowUp({ prompt, title, description, context, turns, language, remaining }) {
  const instruction = String(prompt || "").trim().slice(0, 4000);
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `${instruction}\n\nReturn JSON {"followUp":""}. followUp is one question for the respondent or an empty string when no follow-up is needed. Do not add other fields. Tags such as <PERSON>, <EMAIL> or <PHONE> stand for removed personal data: never repeat them, refer to the person in general terms. Write in language: ${language}. At most ${remaining} follow-ups remain. Do not mix languages.`,
      },
      {
        role: "user",
        content: JSON.stringify({
          title: String(title || "").slice(0, 500),
          description: String(description || "").slice(0, 1000),
          context: String(context || "").slice(0, 8000),
          turns,
        }).slice(0, 24000),
      },
    ],
    400
  );
  return { followUp: String(data.followUp || "").trim().slice(0, 1000), usage };
}

function poolSource(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  for (const key of ["values", "answers", "options", "items"]) {
    if (Array.isArray(raw[key])) return raw[key];
  }
  return [];
}

function poolTexts(raw, limit) {
  const seen = new Set();
  const list = [];
  for (const item of poolSource(raw)) {
    const text = String(item?.text ?? item?.value ?? item?.label ?? item ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
    if (!text || text === "[object Object]" || seen.has(text)) continue;
    seen.add(text);
    list.push(text);
    if (list.length === DUMMY_POOL_SIZE) break;
  }
  return list;
}

export async function dummyAnswerPools({ questions, fields, language } = {}) {
  const openItems = (Array.isArray(questions) ? questions : [])
    .filter((question) => question?.id && OPEN_ANSWER_TYPES.has(question.type))
    .map((question) => ({
      id: String(question.id),
      type: question.type,
      title: String(question.title || "").slice(0, 300),
      description: String(question.description || "").slice(0, 300),
    }));
  const fieldItems = (Array.isArray(fields) ? fields : [])
    .filter((field) => field?.id)
    .map((field) => ({
      id: String(field.id),
      type: "hidden",
      title: String(field.name || "Pole ukryte").slice(0, 80),
      param: String(field.param || "").slice(0, 64),
    }));
  const items = [...openItems, ...fieldItems];
  if (!items.length) return { pools: {}, usage: null };
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Invent plausible survey respondent answers. Return JSON {"answers":{"id":["answer"]}}. For each id provide exactly ${DUMMY_POOL_SIZE} distinct answers in ${languageEnglish(language || "en")}. Each item must differ. For short_text at most a few words. For long_text and probe one or two sentences. For hidden provide values that could appear after = in the URL for the given parameter. Use varied sources, codes, or campaigns, not the parameter name. No numbering or commentary. Do not mix languages.`,
      },
      { role: "user", content: JSON.stringify(items).slice(0, 14000) },
    ],
    Math.min(7000, 300 + items.length * DUMMY_POOL_SIZE * 28)
  );
  const bag = data?.answers && typeof data.answers === "object" ? data.answers : data;
  const listed = Array.isArray(bag)
    ? Object.fromEntries(bag.map((entry) => [String(entry?.id || ""), entry]))
    : bag && typeof bag === "object" ? bag : {};
  const pools = {};
  for (const item of items) {
    const limit = item.type === "hidden" || item.type === "short_text" ? 180 : 400;
    const blocked = item.type === "hidden" ? item.param.toLowerCase() : "";
    const list = poolTexts(listed[item.id], limit).filter((text) => text.toLowerCase() !== blocked);
    if (list.length < DUMMY_MIN_POOL) throw new Error("AI did not prepare an answer pool");
    pools[item.id] = list;
  }
  return { pools, usage };
}

export async function probeSummary({ title, turns, language }) {
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Return JSON {"summary":""}. Write 2 to 4 sentences in language: ${language}. Summarize only what the respondent said. Do not add facts or judge the person. Do not mix languages.`,
      },
      {
        role: "user",
        content: JSON.stringify({
          title: String(title || "").slice(0, 500),
          turns,
        }).slice(0, 24000),
      },
    ],
    500
  );
  const summary = String(data.summary || "").trim().slice(0, 2000);
  if (!summary) throw new Error("AI did not prepare a summary");
  return { summary, usage };
}
