import ExcelJS from "exceljs";
import { formatDate } from "@/lib/labels";
import { formatAnswer, listQuestions } from "@/lib/logic";
import { answerDisplay } from "@/lib/summary";
import { fileSlug } from "@/lib/text";

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[";\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function titles(questions) {
  const seen = new Map();
  return questions.map((question) => {
    const base = question.title || "Pytanie";
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

function responseCells(response, questions, collectorNames) {
  return [
    formatDate(response.completedAt),
    collectorNames.get(String(response.collectorId)) || "Usunięty kolektor",
    response.recipientEmail || "",
    Math.round((response.durationMs || 0) / 1000),
    ...questions.map((question) => {
      const answer = (response.answers || []).find((item) => item.questionId === question.id);
      return answerDisplay(question, answer) || (answer ? formatAnswer(question, answer.value) : "");
    }),
  ];
}

export function toCsv(survey, responses, collectorNames) {
  const questions = listQuestions(survey);
  const header = ["Data", "Kolektor", "Odbiorca", "Czas (s)", ...titles(questions)];
  const lines = [header.map(csvCell).join(";")];
  for (const response of responses) {
    lines.push(responseCells(response, questions, collectorNames).map(csvCell).join(";"));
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
    for (const text of item.texts || []) overview.addRow(["", text, ""]);
  }
  overview.columns = [{ width: 42 }, { width: 48 }, { width: 18 }];

  const sheet = workbook.addWorksheet("Odpowiedzi");
  const questions = listQuestions(survey);
  const header = ["Data", "Kolektor", "Odbiorca", "Czas (s)", ...titles(questions)];
  sheet.addRow(header);
  sheet.getRow(1).font = { bold: true };
  for (const response of responses) sheet.addRow(responseCells(response, questions, collectorNames));
  sheet.columns = header.map((label) => ({ width: Math.min(40, Math.max(14, label.length + 2)) }));

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function exportFilename(title, extension) {
  return `${fileSlug(title)}.${extension}`;
}
