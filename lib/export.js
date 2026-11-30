import ExcelJS from "exceljs";
import { fileDisplayName, isFile, normalizeFileSettings } from "@/lib/files";
import { languageName } from "@/lib/i18n";
import { formatDate, isContentBlock } from "@/lib/labels";
import { formatAnswer, listQuestions } from "@/lib/logic";
import { maxDiffDesign } from "@/lib/maxdiff";
import { labelTokens } from "@/lib/pipe";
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

function analysisLabel(status) {
  if (status === "ready") return "Gotowa";
  if (status === "pending") return "W toku";
  if (status === "failed") return "Nieudana";
  return "";
}

function analysisFields(title, question) {
  const fields = [];
  const recording = isRecording(question.type);
  const settings = recording ? normalizeRecordingSettings(question.settings) : null;
  if (recording && settings.transcript) {
    fields.push({
      header: `${title} — transkrypcja`,
      read: (answer) => answer?.analysis?.transcript || "",
    });
  }
  if (recording && settings.summary) {
    fields.push({
      header: `${title} — podsumowanie AI`,
      read: (answer) => answer?.analysis?.summary || "",
    });
  }
  for (const topic of questionTopics(question)) {
    fields.push({
      header: `${title} — sentyment — ${topic.name}`,
      read: (answer) => topicScore(answer, topic),
    });
  }
  if (recording ? recordingNeedsAnalysis(question) : probeNeedsAnalysis(question)) {
    fields.push({
      header: `${title} — analiza`,
      read: (answer) => analysisLabel(answer?.analysis?.status),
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

function simpleField(survey, question) {
  const header = titled(survey, question.title, "Pytanie");
  return [{
    header,
    read: (answer) => answerDisplay(question, answer) || (answer ? formatAnswer(question, answer.value) : ""),
  }];
}

function questionFields(survey, question) {
  const title = titled(survey, question.title, "Pytanie");
  if (question.type === "matrix" && (question.rows || []).length) {
    return question.rows.map((row, index) => ({
      header: `${title} — ${titled(survey, row.label, `Wiersz ${index + 1}`)}`,
      read: (answer) => asCell(choiceLabel(survey, question, answer?.value?.[row.id])),
    }));
  }
  if (question.type === "multi" && (question.options || []).length) {
    return question.options.map((option, index) => ({
      header: `${title} — ${titled(survey, option.label, `Opcja ${index + 1}`)}`,
      read: (answer) => (selectedIds(answer?.value).includes(option.id) ? 1 : ""),
    }));
  }
  if (question.type === "ranking" && (question.options || []).length) {
    return question.options.map((option, index) => ({
      header: `${title} — ${titled(survey, option.label, `Opcja ${index + 1}`)}`,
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
          header: `${title} — zestaw ${index + 1} — najważniejsze`,
          read: (answer) => choiceLabel(survey, question, Array.isArray(answer?.value) ? answer.value[index]?.best : ""),
        },
        {
          header: `${title} — zestaw ${index + 1} — najmniej ważne`,
          read: (answer) => choiceLabel(survey, question, Array.isArray(answer?.value) ? answer.value[index]?.worst : ""),
        },
      ]);
    }
  }
  if (question.type === "probe") {
    const followups = normalizeProbeSettings(question.settings).maxFollowups;
    const fields = [{
      header: title,
      read: (answer) => probeClean(answer)?.turns?.find((turn) => turn.role === "respondent")?.text || "",
    }];
    for (let index = 1; index <= followups; index += 1) {
      fields.push({
        header: `${title} — pytanie ${index}`,
        read: (answer) => probeClean(answer)?.turns?.filter((turn) => turn.role === "agent")[index - 1]?.text || "",
      });
      fields.push({
        header: `${title} — dopowiedź ${index}`,
        read: (answer) => probeClean(answer)?.turns?.filter((turn) => turn.role === "respondent")[index]?.text || "",
      });
    }
    fields.push({
      header: `${title} — podsumowanie`,
      read: (answer) => probeClean(answer)?.summary || "",
    });
    fields.push(...analysisFields(title, question));
    return fields;
  }
  if (isRecording(question.type)) {
    const fields = [{
      header: title,
      read: (answer) => {
        const ms = Number(answer?.value?.durationMs);
        if (Number.isFinite(ms) && ms > 0) return Math.round(ms / 1000);
        if (answer?.value?.key) return question.type === "video" ? "Nagranie wideo" : "Nagranie audio";
        return "";
      },
    }];
    fields.push(...analysisFields(title, question));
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
      header: `${title} — plik ${index + 1}`,
      read: readAt(index),
    }));
  }
  return simpleField(survey, question);
}

function answerFields(survey) {
  return answerQuestions(survey).flatMap((question) =>
    questionFields(survey, question).map((field) => ({ ...field, questionId: question.id }))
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

function sourceLabel(source) {
  if (source === "dummy") return "Testowe";
  return source ? String(source) : "";
}

function responseCells(response, survey, collectorNames, paramKeys, attributeKeys) {
  const params = storedParams(response);
  const attributes = storedAttributes(response);
  const answers = new Map((response.answers || []).map((item) => [item.questionId, item]));
  return [
    formatDate(response.completedAt),
    formatDate(response.startedAt),
    collectorNames.get(String(response.collectorId)) || "Usunięty kolektor",
    response.recipientEmail || "",
    Math.round((response.durationMs || 0) / 1000),
    languageName(response.locale) || "",
    sourceLabel(response.source),
    ...paramKeys.map((key) => params[key] ?? ""),
    ...attributeKeys.map((key) => attributes[key] ?? ""),
    ...answerFields(survey).map((field) => field.read(answers.get(field.questionId) || null)),
  ];
}

function headerRow(survey, paramKeys, attributeKeys) {
  const params = new Set(paramKeys);
  const attributes = attributeKeys.map((key) => (params.has(key) ? `${key} (atrybut)` : key));
  const labels = [
    "Data zakończenia",
    "Data rozpoczęcia",
    "Kolektor",
    "E-mail",
    "Czas (s)",
    "Język",
    "Źródło",
    ...paramKeys,
    ...attributes,
    ...answerFields(survey).map((field) => field.header),
  ];
  return uniqueLabels(labels);
}

function answerQuestions(survey) {
  return listQuestions(survey).filter((question) => !isContentBlock(question.type));
}

export function responseColumns(survey, paramKeys, attributeKeys) {
  return headerRow(survey, paramKeys, attributeKeys);
}

export function responseValues(response, survey, collectorNames, paramKeys, attributeKeys) {
  return responseCells(response, survey, collectorNames, paramKeys, attributeKeys);
}

export function toCsv(survey, responses, collectorNames) {
  const params = sortedKeys(responses, storedParams);
  const attributes = sortedKeys(responses, storedAttributes);
  const header = responseColumns(survey, params, attributes);
  const lines = [header.map(csvCell).join(";")];
  for (const response of responses) {
    lines.push(responseValues(response, survey, collectorNames, params, attributes).map(csvCell).join(";"));
  }
  return `\uFEFF${lines.join("\n")}`;
}

export async function toXlsx(survey, responses, collectorNames, summary) {
  const workbook = new ExcelJS.Workbook();
  const overview = workbook.addWorksheet("Podsumowanie");
  overview.addRow(["Pytanie", "Odpowiedź", "Liczba"]);
  overview.getRow(1).font = { bold: true };
  for (const item of summary) {
    overview.addRow([item.title, `Odpowiedzi: ${item.total}`, item.avg != null ? `Średnia: ${item.avg}` : ""]);
    for (const row of item.items || []) overview.addRow(["", row.label, row.value]);
    for (const row of item.maxdiff || []) {
      overview.addRow(["", `${row.label} / najważniejsze`, row.best]);
      overview.addRow(["", `${row.label} / najmniej ważne`, row.worst]);
      overview.addRow(["", `${row.label} / wynik`, row.score]);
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

  const sheet = workbook.addWorksheet("Odpowiedzi");
  const params = sortedKeys(responses, storedParams);
  const attributes = sortedKeys(responses, storedAttributes);
  const header = responseColumns(survey, params, attributes);
  sheet.addRow(header);
  sheet.getRow(1).font = { bold: true };
  for (const response of responses) sheet.addRow(responseValues(response, survey, collectorNames, params, attributes).map(plainCell));
  sheet.columns = header.map((label) => ({ width: Math.min(40, Math.max(14, label.length + 2)) }));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function exportFilename(title, extension) {
  return `${fileSlug(title)}.${extension}`;
}
