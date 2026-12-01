import { isContentBlock } from "@/lib/labels";
import { buttonInk, resolveTheme } from "@/lib/theme";
import { escapeHtml } from "@/lib/text";

function sameTitle(question, survey) {
  const title = String(question?.title || "").trim();
  const surveyTitle = String(survey?.title || "").trim();
  return Boolean(title) && title === surveyTitle;
}

function isTitleParagraph(question, survey) {
  return question?.type === "text" && (!String(survey?.title || "").trim() || sameTitle(question, survey));
}

export function questionsInMailOrder(survey) {
  const list = [];
  for (const page of survey?.pages || []) {
    for (const question of page?.questions || []) {
      if (question?.id) list.push(question);
    }
  }
  return list;
}

export function firstAnswerQuestion(survey) {
  const questions = questionsInMailOrder(survey);
  const start = questions[0] && isTitleParagraph(questions[0], survey) ? 1 : 0;
  for (let index = start; index < questions.length; index += 1) {
    if (isContentBlock(questions[index].type)) continue;
    return questions[index];
  }
  return null;
}

export function questionSupportsEmbed(question) {
  return Boolean(question && ["single", "dropdown", "nps", "rating"].includes(question.type));
}

export function embedChoices(question) {
  if (!questionSupportsEmbed(question)) return [];
  if (question.type === "nps") {
    return Array.from({ length: 11 }, (_, value) => ({ value: String(value), label: String(value) }));
  }
  if (question.type === "rating") {
    const max = Math.min(10, Math.max(2, Number(question.settings?.max) || 5));
    return Array.from({ length: max }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));
  }
  return (question.options || [])
    .filter((option) => option?.id)
    .map((option) => ({ value: String(option.id), label: String(option.label || option.id) }));
}

export function appendPick(link, questionId, value) {
  const href = String(link || "");
  const pick = `${questionId}:${value}`;
  const joiner = href.includes("?") ? "&" : "?";
  return `${href}${joiner}pick=${encodeURIComponent(pick)}`;
}

export function embeddedQuestionHtml(question, link, theme) {
  const choices = embedChoices(question);
  if (!choices.length) return "";
  const resolved = resolveTheme(theme);
  const primary = resolved.primary;
  const ink = buttonInk(primary);
  const buttons = choices.map((choice) => {
    const href = appendPick(link, question.id, choice.value);
    return `<a href="${escapeHtml(href)}" style="display:inline-block;margin:4px 6px 4px 0;padding:8px 12px;border-radius:8px;background:${escapeHtml(primary)};color:${escapeHtml(ink)};text-decoration:none;font-family:sans-serif;font-size:14px;font-weight:600">${escapeHtml(choice.label)}</a>`;
  }).join("");
  const title = String(question.title || "").trim();
  const heading = title
    ? `<p style="margin:16px 0 8px;font-family:sans-serif;font-size:15px;font-weight:600;line-height:1.4">${escapeHtml(title)}</p>`
    : "";
  return `${heading}<p style="margin:0 0 8px;font-family:sans-serif">${buttons}</p>`;
}

export function parsePick(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = String(raw || "").trim();
  const split = text.indexOf(":");
  if (split <= 0) return null;
  const questionId = text.slice(0, split).trim();
  const optionId = text.slice(split + 1).trim();
  if (!questionId || !optionId) return null;
  return { questionId, optionId };
}

export function seedPick(survey, pick) {
  const parsed = typeof pick === "string" ? parsePick(pick) : pick;
  if (!parsed) return {};
  const question = firstAnswerQuestion(survey);
  if (!question || question.id !== parsed.questionId || !questionSupportsEmbed(question)) return {};
  const choices = embedChoices(question);
  if (!choices.some((choice) => choice.value === parsed.optionId)) return {};
  const value = question.type === "nps" || question.type === "rating" ? Number(parsed.optionId) : parsed.optionId;
  return { [question.id]: value };
}

export function mailingWantsQuestion(html, embedded = false) {
  return Boolean(embedded) || /\{\{\s*pierwsze_pytanie\s*\}\}/.test(String(html || ""));
}

export function surveyButtonHtml() {
  return '<p style="margin:24px 0"><a href="{{link}}" style="background:#5d16cd;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block">Wypełnij ankietę</a></p>';
}

export function hasSurveyLink(html) {
  return /\{\{\s*link\s*\}\}/.test(String(html || ""));
}

export function ensureSurveyLink(html) {
  const source = String(html || "");
  if (hasSurveyLink(source)) return source;
  return `${source}${surveyButtonHtml()}`;
}

export function withoutPlainSurveyButton(html) {
  return String(html || "")
    .replace(/<p\b[^>]*>\s*<a\b[^>]*href\s*=\s*"\{\{link\}\}"[^>]*>[\s\S]*?<\/a>\s*<\/p>/gi, "")
    .replace(/<a\b[^>]*href\s*=\s*"\{\{link\}\}"[^>]*>[\s\S]*?<\/a>/gi, "");
}
