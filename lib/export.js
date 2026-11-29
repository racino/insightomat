import ExcelJS from "exceljs";
import { languageName } from "@/lib/i18n";
import { formatDate, isContentBlock } from "@/lib/labels";
import { formatAnswer, listQuestions } from "@/lib/logic";
import { labelTokens } from "@/lib/pipe";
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

function titles(survey, questions) {
  const seen = new Map();
  return questions.map((question) => {
    const base = labelTokens(question.title, survey) || "Pytanie";
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base} (${count})`;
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

function responseCells(response, questions, collectorNames, paramKeys, attributeKeys) {
  const params = storedParams(response);
  const attributes = storedAttributes(response);
  return [
    formatDate(response.completedAt),
    collectorNames.get(String(response.collectorId)) || "Usunięty kolektor",
    response.recipientEmail || "",
    Math.round((response.durationMs || 0) / 1000),
    languageName(response.locale) || "",
    ...paramKeys.map((key) => params[key] ?? ""),
    ...attributeKeys.map((key) => attributes[key] ?? ""),
    ...questions.map((question) => {
      const answer = (response.answers || []).find((item) => item.questionId === question.id);
      return answerDisplay(question, answer) || (answer ? formatAnswer(question, answer.value) : "");
    }),
  ];
}

function headerRow(survey, questions, paramKeys, attributeKeys) {
  const params = new Set(paramKeys);
  const attributes = attributeKeys.map((key) => (params.has(key) ? `${key} (atrybut)` : key));
  return ["Data", "Kolektor", "Odbiorca", "Czas (s)", "Język", ...paramKeys, ...attributes, ...titles(survey, questions)];
}

function answerQuestions(survey) {
  return listQuestions(survey).filter((question) => !isContentBlock(question.type));
}

export function toCsv(survey, responses, collectorNames) {
  const questions = answerQuestions(survey);
  const params = sortedKeys(responses, storedParams);
  const attributes = sortedKeys(responses, storedAttributes);
  const header = headerRow(survey, questions, params, attributes);
  const lines = [header.map(csvCell).join(";")];
  for (const response of responses) {
    lines.push(responseCells(response, questions, collectorNames, params, attributes).map(csvCell).join(";"));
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
  const questions = answerQuestions(survey);
  const params = sortedKeys(responses, storedParams);
  const attributes = sortedKeys(responses, storedAttributes);
  const header = headerRow(survey, questions, params, attributes);
  sheet.addRow(header);
  sheet.getRow(1).font = { bold: true };
  for (const response of responses) sheet.addRow(responseCells(response, questions, collectorNames, params, attributes).map(plainCell));
  sheet.columns = header.map((label) => ({ width: Math.min(40, Math.max(14, label.length + 2)) }));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function exportFilename(title, extension) {
  return `${fileSlug(title)}.${extension}`;
}
