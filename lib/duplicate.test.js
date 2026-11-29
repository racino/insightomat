import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { duplicatePage, duplicateQuestion } from "./duplicate.js";

describe("kopiowanie", () => {
  it("daje pytaniu nowe id i podmienia własne opcje w warunku", () => {
    const question = {
      id: "q1",
      type: "single",
      title: "Czy",
      options: [
        { id: "tak", label: "Tak" },
        { id: "nie", label: "Nie" },
      ],
      rows: [{ id: "r1", label: "Wiersz" }],
      columns: [{ id: "c1", label: "Kolumna" }],
      settings: { topics: [{ id: "t1", name: "Obsługa", description: "" }] },
      displayCondition: {
        op: "and",
        clauses: [
          { id: "cl1", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] },
          { id: "cl2", source: { type: "question", id: "q-obok" }, operator: "in", value: ["zostaw"] },
          { id: "cl3", source: { type: "variable", id: "var1" }, operator: "eq", value: "premium" },
        ],
      },
      logic: [{ id: "rule1", operator: "selected", value: "nie", action: "goto_page", targetId: "p-obok" }],
    };

    const copy = duplicateQuestion(question);

    assert.notEqual(copy.id, "q1");
    assert.equal(copy.title, "Czy");
    assert.notEqual(copy.options[0].id, "tak");
    assert.equal(copy.options[0].label, "Tak");
    assert.notEqual(copy.options[1].id, "nie");
    assert.notEqual(copy.rows[0].id, "r1");
    assert.equal(copy.rows[0].label, "Wiersz");
    assert.notEqual(copy.columns[0].id, "c1");
    assert.notEqual(copy.settings.topics[0].id, "t1");
    assert.equal(copy.settings.topics[0].name, "Obsługa");

    const own = copy.displayCondition.clauses[0];
    assert.notEqual(own.id, "cl1");
    assert.equal(own.source.id, copy.id);
    assert.deepEqual(own.value, [copy.options[0].id]);

    const other = copy.displayCondition.clauses[1];
    assert.equal(other.source.id, "q-obok");
    assert.deepEqual(other.value, ["zostaw"]);
    assert.equal(copy.displayCondition.clauses[2].source.id, "var1");
    assert.equal(copy.displayCondition.clauses[2].value, "premium");

    assert.notEqual(copy.logic[0].id, "rule1");
    assert.equal(copy.logic[0].value, copy.options[1].id);
    assert.equal(copy.logic[0].targetId, "p-obok");

    assert.equal(question.id, "q1");
    assert.equal(question.options[0].id, "tak");
    assert.equal(question.displayCondition.clauses[0].id, "cl1");
  });

  it("przepisuje warunki wewnątrz strony i zostawia skok na inną stronę", () => {
    const page = {
      id: "p1",
      title: "Strona 1",
      description: "Opis",
      displayCondition: {
        op: "and",
        clauses: [{ id: "pc", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] }],
      },
      jumps: [
        {
          id: "j-self",
          when: { op: "and", clauses: [{ id: "jc", source: { type: "question", id: "q2" }, operator: "in", value: ["nie"] }] },
          target: { type: "page", id: "p1" },
        },
        {
          id: "j-out",
          when: { op: "and", clauses: [{ id: "jo", source: { type: "question", id: "q-obok" }, operator: "eq", value: "zostaw" }] },
          target: { type: "page", id: "p-obok" },
        },
        {
          id: "j-q",
          when: { op: "or", clauses: [{ id: "jq", source: { type: "variable", id: "var1" }, operator: "eq", value: "a" }] },
          target: { type: "question", id: "q2" },
        },
      ],
      questions: [
        {
          id: "q1",
          type: "single",
          title: "A",
          options: [
            { id: "tak", label: "Tak" },
            { id: "nie", label: "Nie" },
          ],
        },
        {
          id: "q2",
          type: "single",
          title: "B",
          options: [{ id: "x", label: "X" }],
          displayCondition: {
            op: "or",
            clauses: [
              {
                op: "and",
                clauses: [{ id: "nested", source: { type: "question", id: "q1" }, operator: "in", value: ["tak", "zostaw"] }],
              },
            ],
          },
        },
      ],
    };

    const copy = duplicatePage(page);
    const first = copy.questions[0];
    const second = copy.questions[1];
    const tak = first.options[0].id;
    const nie = first.options[1].id;

    assert.notEqual(copy.id, "p1");
    assert.equal(copy.description, "Opis");
    assert.equal(copy.questions.length, 2);
    assert.notEqual(first.id, "q1");
    assert.notEqual(second.id, "q2");
    assert.notEqual(tak, "tak");
    assert.equal(first.options[0].label, "Tak");

    assert.notEqual(copy.displayCondition.clauses[0].id, "pc");
    assert.equal(copy.displayCondition.clauses[0].source.id, first.id);
    assert.deepEqual(copy.displayCondition.clauses[0].value, [tak]);

    assert.notEqual(copy.jumps[0].id, "j-self");
    assert.equal(copy.jumps[0].target.id, copy.id);
    assert.equal(copy.jumps[0].when.clauses[0].source.id, second.id);
    assert.deepEqual(copy.jumps[0].when.clauses[0].value, [nie]);

    assert.equal(copy.jumps[1].target.id, "p-obok");
    assert.equal(copy.jumps[1].target.type, "page");
    assert.equal(copy.jumps[1].when.clauses[0].source.id, "q-obok");
    assert.equal(copy.jumps[1].when.clauses[0].value, "zostaw");

    assert.equal(copy.jumps[2].target.type, "question");
    assert.equal(copy.jumps[2].target.id, second.id);
    assert.equal(copy.jumps[2].when.clauses[0].source.id, "var1");

    const nested = second.displayCondition.clauses[0].clauses[0];
    assert.notEqual(nested.id, "nested");
    assert.equal(nested.source.id, first.id);
    assert.deepEqual(nested.value, [tak, "zostaw"]);

    assert.equal(page.id, "p1");
    assert.equal(page.questions[0].id, "q1");
    assert.equal(page.jumps[1].target.id, "p-obok");
    assert.equal(page.questions[1].displayCondition.clauses[0].clauses[0].value[0], "tak");
  });
});
