import OpenAI, { toFile } from "openai";
import { acceptMapping, fillMapping, heuristicMapping } from "@/lib/branchList";
import { DUMMY_POOL_SIZE, DUMMY_MIN_POOL, OPEN_ANSWER_TYPES } from "@/lib/dummy";
import { languageEnglish } from "@/lib/i18n";
import { QUESTION_TYPES } from "@/lib/labels";
import { normalizeSurvey } from "@/lib/shape";
import { clampText, hexColor } from "@/lib/text";
import { surveyBriefMessage } from "@/lib/brief";
import { buttonInk } from "@/lib/theme";

const TYPES = QUESTION_TYPES.map((item) => item.id).join(", ");

function client() {
  if (!process.env.OPENAI_API_KEY) throw new Error("Brak klucza OPENAI_API_KEY");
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
  if (error?.status === 401) throw new Error("Klucz OPENAI_API_KEY został odrzucony");
  if (/model .* (not found|does not exist)|invalid model/i.test(message)) {
    throw new Error("Wybrany model AI nie jest dostępny");
  }
  throw new Error("Nie udało się uzyskać odpowiedzi AI");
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
  if (!text.trim()) throw new Error("AI nie zwróciło treści");
  try {
    return { data: JSON.parse(text), usage };
  } catch {
    throw new Error("AI zwróciło nieprawidłowy JSON");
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
  if (!message) throw new Error("AI nie zwróciło treści");
  return { message, usage: readUsage(response) };
}

export async function generateSurveyDraft({ prompt = "", material = "" } = {}) {
  const text = surveyBriefMessage({ prompt, material });
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content: `Jesteś badaczem i układasz ankiety po polsku. Zwróć JSON {"title":"","description":"","pages":[{"id":"p1","title":"","description":"","questions":[{"id":"q1","type":"single","title":"","description":"","required":true,"options":[{"id":"q1a","label":""}],"rows":[],"columns":[],"settings":{}}]}]}. Dozwolone type: ${TYPES}. Dla single, multi, dropdown i ranking podaj od 2 do 7 opcji. Dla maxdiff podaj od 6 do 12 opcji i settings.perSet od 3 do 5. Dla matrix podaj rows i columns. Dla rating ustaw settings.max od 3 do 10. Dla branch zostaw options, rows i columns puste: to wybór oddziału z katalogu firmy. Typu probe używaj tylko wtedy, gdy polecenie wprost prosi o dopytywanie, pogłębianie odpowiedzi albo pogłębienie odpowiedzi AI. Wtedy options, rows i columns zostaw puste, settings.maxFollowups ustaw od 1 do 8, a settings.prompt zostaw pusty. Typów audio i video nie używaj, chyba że polecenie wprost prosi o nagranie głosu albo wideo. Wtedy options, rows i columns zostaw puste, a settings ustaw na maxDurationSec 120, transcript true, summary false, topicsEnabled false i topics jako pustą tablicę. Typu file nie używaj, chyba że polecenie wprost prosi o wgranie pliku. Wtedy options, rows i columns zostaw puste, a settings ustaw na extensions jako pustą tablicę, maxMb 5 i maxFiles 1. Typu html nie używaj, chyba że polecenie wprost prosi o własny kod. Wtedy settings.html, settings.css i settings.js zawierają ten kod, a options, rows i columns zostaw puste oraz required ustaw na false. Pierwsze pytanie pierwszej strony to type text: title równy tytułowi ankiety, description równy jej opisowi. To nie jest pytanie, oba pola są opcjonalne i mogą występować osobno. required ustaw na false, a options, rows i columns zostaw puste. Dalszych bloków text używaj do śródtytułów. Nie dodawaj warunków wyświetlania ani skoków. Zbuduj od 1 do 4 stron pod cel badania. Gdy w wiadomości jest materiał, oprzyj ankietę na jego treści i nie wymyślaj sprzecznego celu.`,
      },
      { role: "user", content: text },
    ],
    32000,
    importantModelName()
  );
  const normalized = normalizeSurvey({ ...(parsed.survey || parsed), status: "open" });
  if (!normalized.ok) throw new Error(normalized.error || "AI zwróciło nieprawidłową ankietę");
  return { survey: normalized.survey, usage };
}

export async function improveQuestion(question) {
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content:
          'Popraw jedno pytanie ankiety. Zwróć JSON {"title":"","description":"","options":[{"label":""}]}. Pisz po polsku, konkretnie i neutralnie. Jeśli typ nie używa opcji, zwróć pustą tablicę options. Dla maxdiff zwróć od 6 do 12 cech w options.',
      },
      { role: "user", content: JSON.stringify({ type: question?.type, title: question?.title, description: question?.description, options: question?.options || [] }) },
    ],
    800
  );
  const title = String(parsed.title || "").trim();
  if (!title) throw new Error("AI nie zaproponowało treści pytania");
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
  if (!color) throw new Error("AI zwróciło nieprawidłowy kolor");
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
          'Dobierz paletę ankiety z załączonego logo. Zwróć JSON {"primary":"#112233","background":"#f4f7f8","text":"#14212b","card":"#ffffff"}. primary to najmocniejszy kolor marki, nadający się na przycisk. background to tło strony, card to powierzchnia karty, text musi być czytelny na background i na card. Same kolory #rrggbb.',
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Odczytaj kolory z tego logo." },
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

export async function summarizeResults(payload) {
  const { data: parsed, usage } = await complete(
    [
      {
        role: "system",
        content:
          'Jesteś analitykiem badań. Zwróć JSON {"text":""}. Napisz po polsku 2 do 4 krótkich akapitów. Używaj wyłącznie liczb z danych. Nie wymyślaj respondentów ani cytatów spoza próbek. Jeśli odpowiedzi jest mało, napisz to wprost.',
      },
      { role: "user", content: JSON.stringify(payload).slice(0, 24000) },
    ],
    900
  );
  const text = String(parsed.text || "").trim();
  if (!text) throw new Error("AI nie przygotowało podsumowania");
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

export async function scoreRecording({ transcript, wantSummary, topics }) {
  const payload = {
    transcript: String(transcript || "").slice(0, 12000),
    summary: Boolean(wantSummary),
    topics: (topics || []).map((topic) => ({ id: topic.id, name: topic.name, description: topic.description || "" })),
  };
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content:
          'Analizujesz tekst odpowiedzi z ankiety. Zwróć JSON {"summary":"","topics":[{"id":"","score":0,"mentioned":false}]}. summary to 1 do 3 zdań po polsku i tylko gdy summary w danych jest true, inaczej pusty string. Dla każdego tematu z listy ustaw mentioned na true wyłącznie wtedy, gdy mówi o nim respondent. score to sentyment od -1 do 1 z jednym miejscem po przecinku: -1 wyraźnie negatywny, 0 neutralny, 1 wyraźnie pozytywny. Gdy mentioned jest false, score ustaw na 0. Nie dodawaj tematów spoza listy i nie dopisuj faktów spoza tekstu.',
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
            'Mapujesz kolumny pliku CSV z oddziałami sieci sklepów. Zwróć JSON {"name":"","street":"","postalCode":"","city":"","latitude":"","longitude":""}. Wartość to dokładny nagłówek z listy albo pusty string. Jedna kolumna najwyżej raz. name to nazwa sklepu albo oddziału. street to ulica. postalCode to kod pocztowy. city to miasto. latitude i longitude to współrzędne geograficzne. Nie wymyślaj nagłówków.',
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
        content: `Tłumaczysz teksty ankiety z języka ${languageEnglish(sourceLang)} na język ${languageEnglish(targetLang)}. Zwróć JSON {"items":[{"key":"","text":""}]} z dokładnie tymi samymi kluczami. Zachowaj znaczniki {page}, {total}, {min}, {max} i {current}. Zachowaj bez zmian znaczniki w podwójnych klamrach, na przykład {{q:…}}, {{v:…}} i {{klucz}}. Nie dodawaj komentarzy. Nie zostawiaj pustego pola text.`,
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

const MAILING_SHAPE = 'Zwróć JSON {"subject":"","html":""}. subject to temat, najwyżej 120 znaków. html to fragment maila: tabele i style inline, szerokość do 600px, bez skryptów, iframe i zewnętrznych arkuszy. Zostaw {{ankieta}} i inne znaczniki w podwójnych klamrach, na przykład {{imie}}. Obrazki tylko z adresem https, którego jesteś pewien. Nie wymyślaj src. Pisz po polsku, chyba że polecenie albo zrzut jest w innym języku.';

function mailingDraft(data, usage) {
  return {
    subject: String(data?.subject || "").trim(),
    html: String(data?.html || "").trim(),
    usage,
  };
}

export async function reviseMailing({ subject, html, instruction }) {
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Zmieniasz szkic maila z zaproszeniem do ankiety. ${MAILING_SHAPE} Zwróć cały HTML po zmianie, nie samą różnicę. Zachowaj to, czego polecenie nie dotyczy.`,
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
  if (!draft.html) throw new Error("AI nie przygotowało mailingu");
  return draft;
}

export async function mailingFromImage({ bytes, contentType }) {
  const mime = ["image/png", "image/jpeg", "image/webp"].includes(contentType) ? contentType : "image/png";
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Na podstawie zrzutu zbuduj jeden mail z zaproszeniem do ankiety. Odtwórz układ, kolory i teksty. Mail bez linku do ankiety nie ma sensu: zawsze umieść widoczny przycisk albo odnośnik <a href="{{link}}"> z czytelną etykietą, na przykład Wypełnij ankietę. Dodaj go nawet wtedy, gdy na zrzucie nie ma przycisku. Sam znacznik {{pierwsze_pytanie}} nie zastępuje tego linku. ${MAILING_SHAPE}`,
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Zbuduj HTML maila z tego zrzutu." },
          { type: "image_url", image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` } },
        ],
      },
    ],
    16000
  );
  const draft = mailingDraft(data, usage);
  if (!draft.html) throw new Error("AI nie przygotowało mailingu");
  return draft;
}

export async function probeFollowUp({ prompt, title, description, context, turns, language, remaining }) {
  const instruction = String(prompt || "").trim().slice(0, 4000);
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `${instruction}\n\nZwróć JSON {"followUp":""}. followUp to jedno pytanie do respondenta albo pusty string, gdy nie trzeba dopytywać. Nie dodawaj innych pól. Pisz w języku: ${language}. Zostało najwyżej ${remaining} dopytań.`,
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
        content: `Wymyślasz możliwe odpowiedzi respondentów ankiety. Zwróć JSON {"answers":{"id":["odpowiedź"]}}. Dla każdego id podaj dokładnie ${DUMMY_POOL_SIZE} różnych odpowiedzi w języku: ${languageEnglish(language || "pl")}. Każda pozycja ma być inna. Dla short_text najwyżej kilka słów. Dla long_text i probe jedno albo dwa zdania. Dla hidden podaj wartości, które mogą stać w adresie po znaku = przy podanym parametrze. To mają być różne źródła, kody albo kampanie, a nie nazwa parametru. Bez numeracji i bez komentarza.`,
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
    if (list.length < DUMMY_MIN_POOL) throw new Error("AI nie przygotowało puli odpowiedzi");
    pools[item.id] = list;
  }
  return { pools, usage };
}

export async function probeSummary({ title, turns, language }) {
  const { data, usage } = await complete(
    [
      {
        role: "system",
        content: `Zwróć JSON {"summary":""}. Napisz 2 do 4 zdań w języku: ${language}. Streść tylko to, co powiedział respondent. Nie dopisuj faktów i nie oceniaj osoby.`,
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
  if (!summary) throw new Error("AI nie przygotowało podsumowania");
  return { summary, usage };
}
