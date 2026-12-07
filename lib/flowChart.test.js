import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { flowChart } from "./flowChart.js";

function labels(chart) {
  return [...chart.matchAll(/"([^"]*)"/g)].map((match) => match[1]).join("\n");
}

describe("schemat przejść", () => {
  it("ankieta liniowa zawiera pytania, opcje i podziękowanie", () => {
    const chart = flowChart({
      pages: [
        {
          id: "page-1",
          questions: [
            {
              id: "q-secret",
              type: "single",
              title: "Czy korzystasz",
              options: [
                { id: "opt_a", label: "Tak" },
                { id: "opt_b", label: "Nie" },
              ],
            },
            { id: "q-nps", type: "nps", title: "NPS" },
          ],
        },
      ],
    });
    const text = labels(chart);
    assert.match(chart, /^flowchart TD/);
    assert.match(text, /Q1\. Czy korzystasz/);
    assert.match(text, /Tak · Nie/);
    assert.match(text, /Q2\. NPS/);
    assert.match(text, /scale 0-10/);
    assert.match(chart, /otherwise/);
    assert.match(chart, /thanks\(\[Thank you\]\)/);
    assert.equal(chart.includes("Screen-out"), false);
    assert.equal(chart.includes("Cel nie istnieje"), false);
    assert.equal(text.includes("q-secret"), false);
    assert.equal(text.includes("opt_a"), false);
    assert.equal(text.includes("page-1"), false);
  });

  it("skok ma polskie zdanie i właściwy cel", () => {
    const chart = flowChart({
      pages: [
        {
          id: "page-1",
          questions: [
            {
              id: "q-secret",
              type: "single",
              title: "Czy korzystasz",
              options: [
                { id: "opt_a", label: "Tak" },
                { id: "opt_b", label: "Czasem" },
                { id: "opt_c", label: "Nie" },
              ],
            },
            {
              id: "q-nps",
              type: "nps",
              title: "NPS",
              displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q-secret" }, operator: "in", value: ["opt_a", "opt_b"] }] },
            },
          ],
          jumps: [
            {
              id: "jump-1",
              when: { op: "and", clauses: [{ source: { type: "question", id: "q-secret" }, operator: "in", value: ["opt_c"] }] },
              target: { type: "end", id: "screenout" },
            },
          ],
        },
        {
          id: "page-2",
          questions: [{ id: "q-next", type: "short_text", title: "Komentarz" }],
        },
      ],
    });
    const text = labels(chart);
    assert.match(text, /Show if Q1\. Czy korzystasz is one of Tak, Czasem/);
    assert.match(text, /1\. Q1\. Czy korzystasz is one of Nie/);
    assert.match(chart, /screenout\(\[Screen-out\]\)/);
    assert.match(chart, /otherwise/);
    assert.equal(text.includes("opt_c"), false);
    assert.equal(text.includes("q-secret"), false);
    assert.equal(text.includes("jump-1"), false);
  });

  it("błędny cel i zmienne są widoczne bez surowych id", () => {
    const chart = flowChart({
      variables: [{ id: "var-1", type: "hidden", name: "Źródło", param: "src" }],
      pages: [
        {
          id: "page-1",
          questions: [{ id: "q-secret", type: "short_text", title: "Start" }],
          jumps: [
            {
              id: "jump-1",
              when: { op: "and", clauses: [{ source: { type: "question", id: "q-secret" }, operator: "answered" }] },
              target: { type: "legacy", id: "gone" },
            },
          ],
        },
      ],
    });
    const text = labels(chart);
    assert.match(text, /Źródło/);
    assert.match(text, /Error\. 1\. Q1\. Start has an answer/);
    assert.match(chart, /missing\["Target does not exist"\]/);
    assert.equal(text.includes("var-1"), false);
    assert.equal(text.includes("q-secret"), false);
  });
});
