import { isContentBlock } from "@/lib/labels";
import { describeCondition, pageLabel, questionLabel, questionsInOrder } from "@/lib/logicText";
import { adaptSurvey } from "@/lib/rules";

function nodeToken(prefix, id) {
  return `${prefix}${String(id || "x").replace(/[^A-Za-z0-9_]/g, "_")}`;
}

function escapeLabel(value) {
  return String(value || "")
    .replace(/&/g, " i ")
    .replace(/["[\]{}|#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function answerLine(question) {
  if (!question || isContentBlock(question.type)) return "blok treści";
  if (["single", "dropdown", "multi", "ranking", "maxdiff"].includes(question.type)) {
    const labels = (question.options || []).map((option) => escapeLabel(option.label)).filter(Boolean);
    return labels.length ? labels.join(" · ") : "opcje";
  }
  if (question.type === "matrix") {
    const labels = (question.columns || []).map((column) => escapeLabel(column.label)).filter(Boolean);
    return labels.length ? labels.join(" · ") : "macierz";
  }
  if (question.type === "rating") return `skala 1-${Number(question.settings?.max) || 5}`;
  if (question.type === "nps") return "skala 0-10";
  if (question.type === "number") return "liczba";
  if (question.type === "date") return "data";
  if (question.type === "branch") return "oddział";
  if (question.type === "audio" || question.type === "video") return "nagranie";
  if (question.type === "file") return "plik";
  if (question.type === "probe") return "dopytanie";
  return "tekst";
}

function questionText(entry, survey, variables) {
  const lines = [escapeLabel(questionLabel(entry, survey)), answerLine(entry.question)];
  if (entry.question.displayCondition?.clauses?.length) {
    lines.push(`Pokaż, jeśli ${escapeLabel(describeCondition(entry.question.displayCondition, survey, variables))}`);
  }
  return lines.filter(Boolean).join("<br/>");
}

function quoted(text) {
  return `"${text}"`;
}

export function flowChart(input) {
  const adapted = adaptSurvey(input || {});
  const survey = { ...(input || {}), pages: adapted.pages };
  const variables = survey.variables || [];
  const pages = survey.pages || [];
  const order = questionsInOrder(survey);
  const lines = ["flowchart TD"];
  if (variables.length) {
    const names = variables.map((variable) => escapeLabel(variable.name)).filter(Boolean).join(" · ");
    lines.push(`  vars[${quoted(names || "Zmienne")}]`);
    lines.push("  vars --> start");
  }
  lines.push("  start([Start])");

  const firstOf = new Map();
  const lastOf = new Map();
  pages.forEach((page, pageIndex) => {
    const pageId = nodeToken("p_", page.id || pageIndex);
    const entries = order.filter((entry) => entry.page.id === page.id);
    lines.push(`  subgraph ${pageId} [${quoted(escapeLabel(pageLabel(survey, page.id)))}]`);
    if (!entries.length) {
      const lone = nodeToken("empty_", page.id || pageIndex);
      lines.push(`    ${lone}[${quoted(escapeLabel(pageLabel(survey, page.id)))}]`);
      firstOf.set(page.id, lone);
      lastOf.set(page.id, lone);
    }
    entries.forEach((entry, index) => {
      const id = nodeToken("q_", entry.question.id);
      if (index === 0) firstOf.set(page.id, id);
      lastOf.set(page.id, id);
      lines.push(`    ${id}[${quoted(questionText(entry, survey, variables))}]`);
      if (index > 0) lines.push(`    ${nodeToken("q_", entries[index - 1].question.id)} --> ${id}`);
    });
    lines.push("  end");
  });

  const firstPage = pages[0];
  if (firstPage && firstOf.get(firstPage.id)) lines.push(`  start --> ${firstOf.get(firstPage.id)}`);

  const edges = [];
  const used = new Set(["thanks"]);
  pages.forEach((page, pageIndex) => {
    const from = lastOf.get(page.id);
    if (!from) return;
    (page.jumps || []).forEach((jump, index) => {
      const when = escapeLabel(describeCondition(jump.when, survey, variables)) || "zawsze";
      const target = jump.target || {};
      let destination = "missing";
      let broken = target.type === "legacy";
      if (target.type === "end" && target.id === "screenout") destination = "screenout";
      else if (target.type === "end" && target.id === "complete") destination = "thanks";
      else if (target.type === "page") {
        const targetIndex = pages.findIndex((item) => item.id === target.id);
        if (targetIndex < 0) broken = true;
        else {
          destination = firstOf.get(target.id) || "missing";
          if (targetIndex <= pageIndex) broken = true;
        }
      } else if (target.type === "legacy") {
        const host = order.find((entry) => entry.question.id === target.id);
        destination = host ? firstOf.get(host.page.id) || "missing" : "missing";
        broken = true;
      } else broken = true;
      used.add(destination);
      const text = `${broken ? "Błąd. " : ""}${index + 1}. ${when}`;
      edges.push(`  ${from} -->|${quoted(text)}| ${destination}`);
    });
    const next = pages[pageIndex + 1];
    const otherwise = next ? firstOf.get(next.id) || "thanks" : "thanks";
    used.add(otherwise);
    edges.push(`  ${from} -->|${quoted("w przeciwnym razie")}| ${otherwise}`);
  });

  lines.push("  thanks([Podziękowanie])");
  if (used.has("screenout")) lines.push("  screenout([Screen-out])");
  if (used.has("missing")) lines.push(`  missing[${quoted("Cel nie istnieje")}]`);
  lines.push(...edges);

  return lines.join("\n");
}
