import ExcelJS from "exceljs";
import { translate } from "@/lib/locale";
import { fileDisplayName, isFile, normalizeFileSettings } from "@/lib/files";
import { languageName } from "@/lib/i18n";
import { formatDate, isContentBlock } from "@/lib/labels";
import { formatAnswer, listQuestions } from "@/lib/logic";
import { maxDiffDesign } from "@/lib/maxdiff";
import { labelTokens } from "@/lib/pipe";
import { stripsPii } from "@/lib/pii";
import { normalizeProbeSettings, probeNeedsAnalysis, sanitizeProbeAnswer } from "@/lib/probe";
import { isRecording, normalizeRecordingSettings, recordingNeedsAnalysis } from "@/lib/recording";
import { answerDisplay } from "@/lib/summary";
import { fileSlug } from "@/lib/text";

function plainCell(value) {
  if (typeof value === "number") return value;
  const text = String(value ?? "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function csvCell(value) {
  const text = String(plainCell(value) ?? "");
  if (/[";\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function titled(survey, text, fallback) {
  return labelTokens(text, survey) || fallback;
}

function asCell(value) {
  if (value == null || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value).trim();
  if (!text || text === "—") return "";
  if (/^-?\d+(?:[.,]\d+)?$/.test(text)) {
    const number = Number(text.replace(",", "."));
    if (Number.isFinite(number)) return number;
  }
  return text;
}

function choiceLabel(survey, question, id) {
  if (id == null || id === "") return "";
  const option = (question.options || []).find((item) => item.id === id);
  const column = (question.columns || []).find((item) => item.id === id);
  const label = option?.label || column?.label;
  return label ? labelTokens(label, survey) : String(id);
}

function selectedIds(value) {
  if (Array.isArray(value)) return value;
  if (value == null || value === "") return [];
  return [value];
}

function questionTopics(question) {
  if (!question?.settings?.topicsEnabled) return [];
  return (Array.isArray(question.settings.topics) ? question.settings.topics : []).filter((topic) => topic?.name);
}

function analysisLabel(status, locale = "en") {
  if (status === "ready") return translate(locale, "Ready");
  if (status === "pending") return translate(locale, "In progress");
  if (status === "failed") return translate(locale, "Failed");
  return "";
}

function analysisFields(title, question, locale = "en") {
  const fields = [];
  const recording = isRecording(question.type);
  const settings = recording ? normalizeRecordingSettings(question.settings) : null;
  if (recording && settings.transcript) {
    fields.push({
      header: `${title} — ${translate(locale, "Transcript")}`,
      read: (answer) => answer?.analysis?.transcript || "",
    });
  }
  if (recording && settings.summary) {
    fields.push({
      header: `${title} — ${translate(locale, "AI summary")}`,
      read: (answer) => answer?.analysis?.summary || "",
    });
  }
  for (const topic of questionTopics(question)) {
    fields.push({
      header: `${title} — ${translate(locale, "Sentiment")} — ${topic.name}`,
      read: (answer) => topicScore(answer, topic),
    });
  }
  if (recording ? recordingNeedsAnalysis(question) : probeNeedsAnalysis(question)) {
    fields.push({
      header: `${title} — ${translate(locale, "Analysis")}`,
      read: (answer) => analysisLabel(answer?.analysis?.status, locale),
    });
  }
  return fields;
}

function topicScore(answer, topic) {
  const found = (answer?.analysis?.topics || []).find((item) => (topic.id && item?.id === topic.id) || item?.name === topic.name);
  if (!found?.mentioned) return "";
  const score = Number(found.score);
  if (!Number.isFinite(score)) return "";
  return Math.round(Math.max(-1, Math.min(1, score)) * 10) / 10;
}

function probeClean(answer) {
  return sanitizeProbeAnswer(answer?.value);
}

function anonymizedProbe(answer) {
  return sanitizeProbeAnswer(answer?.anonymized);
}

function splitPii(question, fields) {
  if (!stripsPii(question)) return fields.map((field) => ({ header: field.header, read: field.read }));
  return fields.flatMap((field) => [
    { header: `${field.header}_original`, read: field.read },
    { header: `${field.header}_anonymised`, read: field.anonymized },
  ]);
}

function simpleField(survey, question, locale = "en") {
  const header = titled(survey, question.title, translate(locale, "Question"));
  return splitPii(question, [{
    header,
    read: (answer) => answerDisplay(question, answer) || (answer ? formatAnswer(question, answer.value) : ""),
    anonymized: (answer) => (typeof answer?.anonymized === "string" ? answer.anonymized : ""),
  }]);
}

function questionFields(survey, question, locale = "en") {
  const title = titled(survey, question.title, translate(locale, "Question"));
  if (question.type === "matrix" && (question.rows || []).length) {
    return question.rows.map((row, index) => ({
      header: `${title} — ${titled(survey, row.label, translate(locale, "Row {n}", { n: index + 1 }))}`,
      read: (answer) => asCell(choiceLabel(survey, question, answer?.value?.[row.id])),
    }));
  }
  if (question.type === "multi" && (question.options || []).length) {
    return question.options.map((option, index) => ({
      header: `${title} — ${titled(survey, option.label, translate(locale, "Option {n}", { n: index + 1 }))}`,
      read: (answer) => (selectedIds(answer?.value).includes(option.id) ? 1 : ""),
    }));
  }
  if (question.type === "ranking" && (question.options || []).length) {
    return question.options.map((option, index) => ({
      header: `${title} — ${titled(survey, option.label, translate(locale, "Option {n}", { n: index + 1 }))}`,
      read: (answer) => {
        const place = selectedIds(answer?.value).indexOf(option.id);
        return place < 0 ? "" : place + 1;
      },
    }));
  }
  if (question.type === "maxdiff") {
    const sets = maxDiffDesign(question).sets;
    if (sets.length) {
      return sets.flatMap((_, index) => [
        {
          header: `${title} — ${translate(locale, "set {n} — most important", { n: index + 1 })}`,
          read: (answer) => choiceLabel(survey, question, Array.isArray(answer?.value) ? answer.value[index]?.best : ""),
        },
        {
          header: `${title} — ${translate(locale, "set {n} — least important", { n: index + 1 })}`,
          read: (answer) => choiceLabel(survey, question, Array.isArray(answer?.value) ? answer.value[index]?.worst : ""),
        },
      ]);
    }
  }
  if (question.type === "probe") {
    const followups = normalizeProbeSettings(question.settings).maxFollowups;
    const pair = (header, pick) => ({
      header,
      read: (answer) => pick(probeClean(answer)) || "",
      anonymized: (answer) => pick(anonymizedProbe(answer)) || "",
    });
    const texts = [pair(title, (clean) => clean?.turns?.find((turn) => turn.role === "respondent")?.text)];
    for (let index = 1; index <= followups; index += 1) {
      texts.push(pair(`${title} — ${translate(locale, "question {n}", { n: index })}`, (clean) => clean?.turns?.filter((turn) => turn.role === "agent")[index - 1]?.text));
      texts.push(pair(`${title} — ${translate(locale, "follow-up {n}", { n: index })}`, (clean) => clean?.turns?.filter((turn) => turn.role === "respondent")[index]?.text));
    }
    texts.push(pair(`${title} — ${translate(locale, "Summary")}`, (clean) => clean?.summary));
    return [...splitPii(question, texts), ...analysisFields(title, question, locale)];
  }
  if (isRecording(question.type)) {
    const fields = [{
      header: title,
      read: (answer) => {
        const ms = Number(answer?.value?.durationMs);
        if (Number.isFinite(ms) && ms > 0) return Math.round(ms / 1000);
        if (answer?.value?.key) return question.type === "video" ? translate(locale, "Video recording") : translate(locale, "Audio recording");
        return "";
      },
    }];
    fields.push(...analysisFields(title, question, locale));
    return fields;
  }
  if (isFile(question.type)) {
    const count = normalizeFileSettings(question.settings).maxFiles;
    const readAt = (index) => (answer) => {
      const file = Array.isArray(answer?.value) ? answer.value[index] : null;
      return file ? fileDisplayName(file.name) : "";
    };
    if (count <= 1) return [{ header: title, read: readAt(0) }];
    return Array.from({ length: count }, (_, index) => ({
      header: `${title} — ${translate(locale, "file {n}", { n: index + 1 })}`,
      read: readAt(index),
    }));
  }
  return simpleField(survey, question, locale);
}

function answerFields(survey, locale = "en") {
  return answerQuestions(survey).flatMap((question) =>
    questionFields(survey, question, locale).map((field) => ({ ...field, questionId: question.id }))
  );
}

function uniqueLabels(labels) {
  const seen = new Map();
  return labels.map((label) => {
    const count = (seen.get(label) || 0) + 1;
    seen.set(label, count);
    return count === 1 ? label : `${label} (${count})`;
  });
}

function storedObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value;
}

function storedParams(response) {
  return storedObject(response?.params);
}

function storedAttributes(response) {
  return storedObject(response?.attributes);
}

function sortedKeys(responses, read) {
  const keys = new Set();
  for (const response of responses) {
    for (const key of Object.keys(read(response))) keys.add(key);
  }
  return [...keys].sort((left, right) => left.localeCompare(right, "pl"));
}

function sourceLabel(source, locale = "en") {
  if (source === "dummy") return translate(locale, "Test data");
  return source ? String(source) : "";
}

function responseCells(response, survey, collectorNames, paramKeys, attributeKeys, locale = "en") {
  const params = storedParams(response);
  const attributes = storedAttributes(response);
  const answers = new Map((response.answers || []).map((item) => [item.questionId, item]));
  return [
    formatDate(response.completedAt),
    formatDate(response.startedAt),
    collectorNames.get(String(response.collectorId)) || translate(locale, "Deleted collector"),
    response.recipientEmail || "",
    Math.round((response.durationMs || 0) / 1000),
    languageName(response.locale) || "",
    sourceLabel(response.source, locale),
    ...paramKeys.map((key) => params[key] ?? ""),
    ...attributeKeys.map((key) => attributes[key] ?? ""),
    ...answerFields(survey, locale).map((field) => field.read(answers.get(field.questionId) || null)),
  ];
}

function headerRow(survey, paramKeys, attributeKeys, locale = "en") {
  const params = new Set(paramKeys);
  const attributes = attributeKeys.map((key) => (params.has(key) ? `${key} (${translate(locale, "attribute")})` : key));
  const labels = [
    translate(locale, "Completed at"),
    translate(locale, "Started at"),
    translate(locale, "Collector"),
    translate(locale, "Email"),
    translate(locale, "Time (s)"),
    translate(locale, "Language"),
    translate(locale, "Source"),
    ...paramKeys,
    ...attributes,
    ...answerFields(survey, locale).map((field) => field.header),
  ];
  return uniqueLabels(labels);
}

function answerQuestions(survey) {
  return listQuestions(survey).filter((question) => !isContentBlock(question.type));
}

export function responseColumns(survey, paramKeys, attributeKeys, locale = "en") {
  return headerRow(survey, paramKeys, attributeKeys, locale);
}

export function responseValues(response, survey, collectorNames, paramKeys, attributeKeys, locale = "en") {
  return responseCells(response, survey, collectorNames, paramKeys, attributeKeys, locale);
}

export function toCsv(survey, responses, collectorNames, locale = "en") {
  const params = sortedKeys(responses, storedParams);
  const attributes = sortedKeys(responses, storedAttributes);
  const header = responseColumns(survey, params, attributes, locale);
  const lines = [header.map(csvCell).join(";")];
  for (const response of responses) {
    lines.push(responseValues(response, survey, collectorNames, params, attributes, locale).map(csvCell).join(";"));
  }
  return `\uFEFF${lines.join("\n")}`;
}

export async function toXlsx(survey, responses, collectorNames, summary, locale = "en") {
  const workbook = new ExcelJS.Workbook();
  const overview = workbook.addWorksheet(translate(locale, "Summary").slice(0, 31));
  overview.addRow([translate(locale, "Question"), translate(locale, "Answer"), translate(locale, "Count")]);
  overview.getRow(1).font = { bold: true };
  for (const item of summary) {
    overview.addRow([
      item.title,
      translate(locale, "Answers: {total}", { total: item.total }),
      item.avg != null ? translate(locale, "Average: {avg}", { avg: item.avg }) : "",
    ]);
    for (const row of item.items || []) overview.addRow(["", row.label, row.value]);
    for (const row of item.maxdiff || []) {
      overview.addRow(["", `${row.label} / ${translate(locale, "most important")}`, row.best]);
      overview.addRow(["", `${row.label} / ${translate(locale, "least important")}`, row.worst]);
      overview.addRow(["", `${row.label} / ${translate(locale, "Score")}`, row.score]);
    }
    for (const row of item.matrix?.rows || []) {
      for (const column of item.matrix.columns || []) {
        overview.addRow(["", `${row.label} / ${column.label}`, row.counts[column.id] || 0]);
      }
    }
    for (const row of item.sentiment || []) overview.addRow(["", row.label, row.score]);
    for (const clip of item.clips || []) {
      const text = [clip.transcript, clip.summary].filter(Boolean).join(" — ");
      if (text) overview.addRow(["", text, ""]);
    }
    for (const text of item.texts || []) overview.addRow(["", text, ""]);
  }
  overview.columns = [{ width: 42 }, { width: 48 }, { width: 18 }];

  const sheet = workbook.addWorksheet(translate(locale, "Answers").slice(0, 31));
  const params = sortedKeys(responses, storedParams);
  const attributes = sortedKeys(responses, storedAttributes);
  const header = responseColumns(survey, params, attributes, locale);
  sheet.addRow(header);
  sheet.getRow(1).font = { bold: true };
  for (const response of responses) sheet.addRow(responseValues(response, survey, collectorNames, params, attributes, locale).map(plainCell));
  sheet.columns = header.map((label) => ({ width: Math.min(40, Math.max(14, label.length + 2)) }));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function exportFilename(title, extension) {
  return `${fileSlug(title)}.${extension}`;
}
