import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseMarkdown } from "./markdown.js";

function textOf(nodes) {
  return nodes.map((node) => {
    if (node.type === "text") return node.text;
    if (node.type === "break") return "\n";
    if (node.type === "code") return `\`${node.text}\``;
    if (node.type === "link") return textOf(node.children);
    return textOf(node.children || []);
  }).join("");
}

describe("markdown odpowiedzi agenta", () => {
  it("zostawia zwykły tekst i pojedyncze nowe linie", () => {
    const blocks = parseMarkdown("Linia 1\nLinia 2");
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].type, "paragraph");
    assert.equal(textOf(blocks[0].inlines), "Linia 1\nLinia 2");
  });

  it("rozpoznaje pogrubienie, kursywę, kod, listę i link", () => {
    const blocks = parseMarkdown([
      "Mamy **12** odpowiedzi i ankieta_id.",
      "",
      "- pierwsza",
      "- druga *uwaga*",
      "",
      "Szczegóły: [analiza](/surveys/507f1f77bcf86cd799439011/results)",
      "",
      "`status`",
    ].join("\n"));
    assert.equal(blocks[0].inlines.some((node) => node.type === "strong"), true);
    assert.equal(textOf(blocks[0].inlines).includes("ankieta_id"), true);
    assert.equal(blocks[0].inlines.some((node) => node.type === "em"), false);
    assert.equal(blocks[1].type, "list");
    assert.equal(blocks[1].items.length, 2);
    assert.equal(blocks[1].items[1].inlines.some((node) => node.type === "em"), true);
    assert.equal(blocks[2].inlines.find((node) => node.type === "link").href, "/surveys/507f1f77bcf86cd799439011/results");
    assert.equal(blocks[3].inlines[0].type, "code");
  });

  it("nie robi linku z adresu javascript", () => {
    const blocks = parseMarkdown("[zło](javascript:alert(1)) i https://example.com/wynik.");
    const links = blocks[0].inlines.filter((node) => node.type === "link");
    assert.deepEqual(links.map((node) => node.href), ["https://example.com/wynik"]);
    assert.equal(textOf(blocks[0].inlines).includes("javascript:alert(1)"), true);
  });

  it("czyta nagłówek, cytat, tabelę i blok kodu", () => {
    const blocks = parseMarkdown([
      "# Wynik",
      "",
      "> krótko",
      "",
      "| Pytanie | Liczba |",
      "| --- | --- |",
      "| NPS | 12 |",
      "",
      "```",
      "id: 12",
      "```",
    ].join("\n"));
    assert.equal(blocks[0].type, "heading");
    assert.equal(blocks[0].level, 1);
    assert.equal(blocks[1].type, "quote");
    assert.equal(blocks[2].type, "table");
    assert.equal(blocks[2].rows.length, 1);
    assert.equal(blocks[3].type, "code");
    assert.equal(blocks[3].text, "id: 12");
  });
});
