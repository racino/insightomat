import { isContentBlock } from "@/lib/labels";
import { translate } from "@/lib/locale";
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

function answerLine(question, locale) {
  if (!question || isContentBlock(question.type)) return translate(locale, "content block");
  if (["single", "dropdown", "multi", "ranking", "maxdiff"].includes(question.type)) {
    const labels = (question.options || []).map((option) => escapeLabel(option.label)).filter(Boolean);
    return labels.length ? labels.join(" · ") : translate(locale, "options");
  }
  if (question.type === "matrix") {
    const labels = (question.columns || []).map((column) => escapeLabel(column.label)).filter(Boolean);
    return labels.length ? labels.join(" · ") : translate(locale, "matrix");
  }
  if (question.type === "rating") return translate(locale, "scale 1-{max}", { max: Number(question.settings?.max) || 5 });
  if (question.type === "nps") return translate(locale, "scale 0-10");
  if (question.type === "number") return translate(locale, "number");
  if (question.type === "date") return translate(locale, "date");
  if (question.type === "branch") return translate(locale, "branch");
  if (question.type === "audio" || question.type === "video") return translate(locale, "recording");
  if (question.type === "file") return translate(locale, "file");
  if (question.type === "probe") return translate(locale, "follow-up question");
  return translate(locale, "text");
}

function questionText(entry, survey, variables, locale) {
  const lines = [escapeLabel(questionLabel(entry, survey, locale)), answerLine(entry.question, locale)];
  if (entry.question.displayCondition?.clauses?.length) {
    lines.push(`${translate(locale, "Show if")} ${escapeLabel(describeCondition(entry.question.displayCondition, survey, variables, locale))}`);
  }
  return lines.filter(Boolean).join("<br/>");
}

function quoted(text) {
  return `"${text}"`;
}

export function flowChart(input, locale = "en") {
  const adapted = adaptSurvey(input || {});
  const survey = { ...(input || {}), pages: adapted.pages };
  const variables = survey.variables || [];
  const pages = survey.pages || [];
  const order = questionsInOrder(survey);
  const lines = ["flowchart TD"];
  if (variables.length) {
    const names = variables.map((variable) => escapeLabel(variable.name)).filter(Boolean).join(" · ");
    lines.push(`  vars[${quoted(names || translate(locale, "Variables"))}]`);
    lines.push("  vars --> start");
  }
  lines.push("  start([Start])");

  const firstOf = new Map();
  const lastOf = new Map();
  pages.forEach((page, pageIndex) => {
    const pageId = nodeToken("p_", page.id || pageIndex);
    const entries = order.filter((entry) => entry.page.id === page.id);
    lines.push(`  subgraph ${pageId} [${quoted(escapeLabel(pageLabel(survey, page.id, locale)))}]`);
    if (!entries.length) {
      const lone = nodeToken("empty_", page.id || pageIndex);
      lines.push(`    ${lone}[${quoted(escapeLabel(pageLabel(survey, page.id, locale)))}]`);
      firstOf.set(page.id, lone);
      lastOf.set(page.id, lone);
    }
    entries.forEach((entry, index) => {
      const id = nodeToken("q_", entry.question.id);
      if (index === 0) firstOf.set(page.id, id);
      lastOf.set(page.id, id);
      lines.push(`    ${id}[${quoted(questionText(entry, survey, variables, locale))}]`);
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
      const when = escapeLabel(describeCondition(jump.when, survey, variables, locale)) || translate(locale, "always");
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
      const text = `${broken ? `${translate(locale, "Error.")} ` : ""}${index + 1}. ${when}`;
      edges.push(`  ${from} -->|${quoted(text)}| ${destination}`);
    });
    const next = pages[pageIndex + 1];
    const otherwise = next ? firstOf.get(next.id) || "thanks" : "thanks";
    used.add(otherwise);
    edges.push(`  ${from} -->|${quoted(translate(locale, "otherwise"))}| ${otherwise}`);
  });

  lines.push(`  thanks([${translate(locale, "Thank you")}])`);
  if (used.has("screenout")) lines.push("  screenout([Screen-out])");
  if (used.has("missing")) lines.push(`  missing[${quoted(translate(locale, "Target does not exist"))}]`);
  lines.push(...edges);

  return lines.join("\n");
}
