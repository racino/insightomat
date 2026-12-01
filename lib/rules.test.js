import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeCondition, explainQuestion } from "./logicText.js";
import { walkSurvey } from "./logic.js";
import { adaptSurvey, isFilled, traceSurvey } from "./rules.js";
import { normalizePages } from "./shape.js";

function choice(id, labels = ["a", "b"], extra = {}) {
  return {
    id,
    type: "single",
    title: extra.title || id,
    required: Boolean(extra.required),
    options: labels.map((label) => ({ id: label, label })),
    logic: extra.logic || [],
    ...(extra.displayCondition ? { displayCondition: extra.displayCondition } : {}),
  };
}

function text(id, extra = {}) {
  return { id, type: "short_text", title: id, required: false, options: [], logic: [], ...extra };
}

function survey(pages) {
  return { pages };
}

function gate(question, operator, value, answer, variables) {
  const source = question;
  const form = survey([
    {
      id: "p1",
      questions: [
        source,
        {
          id: "gate",
          type: "short_text",
          title: "gate",
          displayCondition: {
            op: "and",
            clauses: [{ id: "c", source: { type: "question", id: source.id }, operator, value }],
          },
        },
      ],
    },
  ]);
  const trace = traceSurvey(form, { [source.id]: answer }, variables);
  return trace.questions.find((item) => item.id === "gate").status === "visible";
}

describe("operatory", () => {
  const single = choice("q1", ["a", "b", "c"]);

  it("in, not_in, puste in i pusta widoczna odpowiedź", () => {
    assert.equal(gate(single, "in", ["a", "b"], "b"), true);
    assert.equal(gate(single, "in", ["a"], "c"), false);
    assert.equal(gate(single, "in", [], "a"), false);
    assert.equal(gate(single, "not_in", ["a"], "b"), true);
    assert.equal(gate(single, "not_in", ["a"], ""), true);
    assert.equal(gate(single, "not_in", ["a"], "a"), false);
    assert.equal(gate(single, "answered", "", "a"), true);
    assert.equal(gate(single, "not_answered", "", ""), true);
    assert.equal(gate(single, "answered", "", ""), false);
  });

  it("multi: część wspólna i puste zaznaczenie", () => {
    const multi = { id: "q1", type: "multi", title: "q1", options: [{ id: "a", label: "a" }, { id: "c", label: "c" }] };
    assert.equal(gate(multi, "in", ["c", "d"], ["a", "c"]), true);
    assert.equal(gate(multi, "in", ["d"], ["a"]), false);
    assert.equal(gate(multi, "not_in", ["a"], []), true);
    assert.equal(gate(multi, "not_in", ["a"], ["c"]), true);
    assert.equal(gate(multi, "not_in", ["a"], ["a", "c"]), false);
  });

  it("liczby, NPS i between włącznie", () => {
    const score = { id: "q1", type: "nps", title: "nps" };
    assert.equal(gate(score, "lt", 7, 6), true);
    assert.equal(gate(score, "lt", 7, 7), false);
    assert.equal(gate(score, "lte", 7, 7), true);
    assert.equal(gate(score, "gt", 7, 8), true);
    assert.equal(gate(score, "gte", 7, 7), true);
    assert.equal(gate(score, "eq", 7, "7"), true);
    assert.equal(gate(score, "neq", 7, 8), true);
    assert.equal(gate(score, "neq", 7, ""), false);
    assert.equal(gate(score, "between", [5, 7], 5), true);
    assert.equal(gate(score, "between", [5, 7], 7), true);
    assert.equal(gate(score, "between", [5, 7], 4), false);
    assert.equal(gate(score, "gte", 7, ""), false);
  });

  it("tekst bez wielkości liter i data", () => {
    assert.equal(gate(text("q1"), "eq", "tak", " Tak "), true);
    assert.equal(gate(text("q1"), "contains", "ani", "To anie"), true);
    assert.equal(gate(text("q1"), "contains", "", "tak"), false);
    assert.equal(gate(text("q1"), "eq", "nie", ""), false);
    const date = { id: "q1", type: "date", title: "data" };
    assert.equal(gate(date, "eq", "2024-01-02", "2024-01-02"), true);
    assert.equal(gate(date, "gt", "2024-01-01", "2024-01-02"), true);
    assert.equal(gate(date, "lt", "2024-01-02", "2024-01-01"), true);
    assert.equal(gate(date, "gte", "2024-05-01", "nie-data"), false);
  });

  it("AND, OR i jedna grupa", () => {
    const form = (condition) =>
      survey([
        {
          id: "p1",
          questions: [choice("q1", ["a", "b"]), { id: "gate", type: "short_text", title: "gate", displayCondition: condition }],
        },
      ]);
    const source = { type: "question", id: "q1" };
    const show = (condition, answer) =>
      traceSurvey(form(condition), { q1: answer }).questions.find((item) => item.id === "gate").status === "visible";
    assert.equal(show({ op: "and", clauses: [{ source, operator: "in", value: ["a"] }, { source, operator: "in", value: ["b"] }] }, "a"), false);
    assert.equal(show({ op: "or", clauses: [{ source, operator: "in", value: ["b"] }, { source, operator: "in", value: ["a"] }] }, "a"), true);
    assert.equal(
      show(
        {
          op: "and",
          clauses: [
            { source, operator: "in", value: ["a"] },
            { op: "or", clauses: [{ source, operator: "in", value: ["b"] }, { source, operator: "in", value: ["a"] }] },
          ],
        },
        "a"
      ),
      true
    );
  });

  it("głębsza grupa daje fałsz", () => {
    const source = { type: "question", id: "q1" };
    const form = survey([
      {
        id: "p1",
        questions: [
          choice("q1"),
          {
            id: "gate",
            type: "short_text",
            title: "gate",
            displayCondition: {
              op: "or",
              clauses: [{ op: "or", clauses: [{ op: "and", clauses: [{ source, operator: "in", value: ["a"] }] }] }],
            },
          },
        ],
      },
    ]);
    const trace = traceSurvey(form, { q1: "a" });
    assert.equal(trace.questions.find((item) => item.id === "gate").status, "hidden");
  });
});

describe("brakujące i ukryte źródła", () => {
  it("ukryte źródło jest fałszem, a not_answered prawdą", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          choice("q0"),
          {
            ...choice("q1"),
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q0" }, operator: "in", value: ["a"] }] },
          },
          {
            id: "whenHidden",
            type: "short_text",
            title: "whenHidden",
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "not_answered" }] },
          },
          {
            id: "whenValue",
            type: "short_text",
            title: "whenValue",
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] },
          },
        ],
      },
    ]);
    const trace = traceSurvey(form, { q0: "b", q1: "a" });
    assert.equal(trace.questions.find((item) => item.id === "q1").status, "hidden");
    assert.equal(trace.questions.find((item) => item.id === "whenHidden").status, "visible");
    assert.equal(trace.questions.find((item) => item.id === "whenValue").status, "hidden");
    assert.deepEqual(trace.answers, { q0: "b" });
  });

  it("nieosiągalne pytanie i brakujące id", () => {
    const form = survey([
      {
        id: "p1",
        jumps: [{ id: "j", when: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] }, target: { type: "page", id: "p3" } }],
        questions: [choice("q1")],
      },
      { id: "p2", questions: [choice("q2")] },
      {
        id: "p3",
        questions: [
          {
            id: "missed",
            type: "short_text",
            title: "missed",
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q2" }, operator: "not_answered" }] },
          },
          {
            id: "missedValue",
            type: "short_text",
            title: "missedValue",
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q2" }, operator: "in", value: ["a"] }] },
          },
          {
            id: "missing",
            type: "short_text",
            title: "missing",
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "gone" }, operator: "not_answered" }] },
          },
        ],
      },
    ]);
    const trace = traceSurvey(form, { q1: "a", q2: "a" });
    assert.equal(trace.questions.find((item) => item.id === "q2").status, "unreached");
    assert.equal(trace.questions.find((item) => item.id === "missed").status, "visible");
    assert.equal(trace.questions.find((item) => item.id === "missedValue").status, "hidden");
    assert.equal(trace.questions.find((item) => item.id === "missing").status, "hidden");
    assert.equal(Object.hasOwn(trace.answers, "q2"), false);
  });

  it("brakująca zmienna jest fałszem także dla not_answered", () => {
    const show = (variables) => {
      const form = survey([
        {
          id: "p1",
          questions: [
            {
              id: "q1",
              type: "short_text",
              title: "q1",
              displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "segment" }, operator: "not_answered" }] },
            },
          ],
        },
      ]);
      return traceSurvey(form, {}, variables).questions[0].status;
    };
    assert.equal(show({}), "hidden");
    assert.equal(show({ segment: "" }), "visible");
    assert.equal(show({ segment: "premium" }), "hidden");
  });

  it("zmienna: eq i contains", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          {
            id: "q1",
            type: "short_text",
            title: "q1",
            displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "segment" }, operator: "eq", value: "premium" }] },
          },
        ],
      },
    ]);
    assert.equal(traceSurvey(form, {}, { segment: "Premium" }).questions[0].status, "visible");
    assert.equal(traceSurvey(form, {}, { segment: "free" }).questions[0].status, "hidden");
  });
});

describe("skoki", () => {
  function jumped() {
    return survey([
      {
        id: "p1",
        questions: [choice("q1")],
        jumps: [
          { id: "first", when: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] }, target: { type: "page", id: "p3" } },
          { id: "second", when: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] }, target: { type: "end", id: "screenout" } },
        ],
      },
      { id: "p2", questions: [text("q2")] },
      { id: "p3", questions: [text("q3")] },
    ]);
  }

  it("pierwsza pasująca reguła wygrywa", () => {
    const trace = traceSurvey(jumped(), { q1: "a" });
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1", "p3"]);
    assert.equal(trace.end.id, "complete");
    assert.equal(trace.questions.find((item) => item.id === "q2").status, "unreached");
  });

  it("brak skoku idzie dalej, screen-out kończy", () => {
    assert.deepEqual(traceSurvey(jumped(), { q1: "b" }).path.map((step) => step.pageId), ["p1", "p2", "p3"]);
    const ended = survey([
      {
        id: "p1",
        questions: [choice("q1")],
        jumps: [{ id: "out", when: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] }, target: { type: "end", id: "screenout" } }],
      },
      { id: "p2", questions: [text("q2")] },
    ]);
    const trace = traceSurvey(ended, { q1: "a" });
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1"]);
    assert.equal(trace.end.id, "screenout");
  });

  it("pusta strona nie wchodzi do ścieżki, ale jej skok działa", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          {
            ...text("q1"),
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: [] }] },
          },
        ],
        jumps: [{ id: "out", when: { op: "and", clauses: [] }, target: { type: "end", id: "screenout" } }],
      },
      { id: "p2", questions: [text("q2")] },
    ]);
    const trace = traceSurvey(form, { q1: "zostaje" });
    assert.deepEqual(trace.path, []);
    assert.equal(trace.end.id, "screenout");
    assert.equal(trace.questions.find((item) => item.id === "q1").status, "hidden");
    assert.equal(Object.hasOwn(trace.answers, "q1"), false);
  });

  it("fałszywa bramka strony nie uruchamia jej skoku", () => {
    const form = survey([
      { id: "p1", questions: [choice("q1")] },
      {
        id: "p2",
        displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: [] }] },
        jumps: [{ id: "out", when: { op: "and", clauses: [] }, target: { type: "end", id: "screenout" } }],
        questions: [text("q2")],
      },
      { id: "p3", questions: [text("q3")] },
    ]);
    const trace = traceSurvey(form, { q1: "a" });
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1", "p3"]);
    assert.equal(trace.end.id, "complete");
    assert.equal(trace.questions.find((item) => item.id === "q2").status, "unreached");
  });

  it("skok wstecz jest pętlą", () => {
    const form = survey([
      { id: "p1", questions: [text("q1")] },
      {
        id: "p2",
        questions: [text("q2")],
        jumps: [{ id: "back", when: { op: "and", clauses: [] }, target: { type: "page", id: "p1" } }],
      },
    ]);
    const trace = traceSurvey(form, {});
    assert.equal(trace.loop, true);
    assert.equal(trace.loopFrom, "p2");
    const walked = walkSurvey(form, {}, trace.path);
    assert.equal(walked.ok, false);
    assert.equal(walked.error, "chrome.loop_rule");
  });

  it("ukryta odpowiedź nie uruchamia skoku", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          choice("q1"),
          {
            ...choice("q2", ["x", "y"]),
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] },
          },
        ],
        jumps: [{ id: "out", when: { op: "and", clauses: [{ source: { type: "question", id: "q2" }, operator: "in", value: ["x"] }] }, target: { type: "end", id: "screenout" } }],
      },
      { id: "p2", questions: [text("q3")] },
    ]);
    const trace = traceSurvey(form, { q1: "b", q2: "x" });
    assert.equal(trace.end.id, "complete");
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1", "p2"]);
    assert.deepEqual(trace.answers, { q1: "b" });
  });
});

describe("adapter starej logiki", () => {
  it("selected i koniec oraz goto_page", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          {
            ...choice("q1"),
            logic: [
              { id: "end-rule", operator: "selected", value: "a", action: "end", targetId: "" },
              { id: "page-rule", operator: "selected", value: "b", action: "goto_page", targetId: "p3" },
            ],
          },
        ],
      },
      { id: "p2", questions: [text("q2")] },
      { id: "p3", questions: [text("q3")] },
    ]);
    assert.equal(traceSurvey(form, { q1: "a" }).end.id, "complete");
    assert.deepEqual(traceSurvey(form, { q1: "a" }).path.map((step) => step.pageId), ["p1"]);
    assert.deepEqual(traceSurvey(form, { q1: "b" }).path.map((step) => step.pageId), ["p1", "p3"]);
    const adapted = adaptSurvey(form);
    assert.deepEqual(adaptSurvey(adapted).pages, adapted.pages);
    assert.deepEqual(form.pages[0].questions[0].logic.length, 2);
  });

  it("skok do pytania na późniejszej stronie ukrywa pytania przed celem", () => {
    const form = survey([
      {
        id: "p1",
        questions: [{ ...choice("q1"), logic: [{ id: "to-q", operator: "selected", value: "a", action: "goto_question", targetId: "target" }] }],
      },
      { id: "p2", questions: [text("middle")] },
      { id: "p3", questions: [text("before"), text("target")] },
    ]);
    const matched = traceSurvey(form, { q1: "a" });
    assert.deepEqual(matched.path.map((step) => step.pageId), ["p1", "p3"]);
    assert.equal(matched.questions.find((item) => item.id === "before").status, "hidden");
    assert.equal(matched.questions.find((item) => item.id === "target").status, "visible");
    const other = traceSurvey(form, { q1: "b" });
    assert.equal(other.questions.find((item) => item.id === "before").status, "visible");
    assert.equal(other.questions.find((item) => item.id === "middle").status, "visible");
  });

  it("gte ukrywa poprzedników tylko gdy warunek skoku zaszedł", () => {
    const form = survey([
      {
        id: "p1",
        questions: [{ id: "q1", type: "nps", title: "nps", logic: [{ id: "score", operator: "gte", value: "7", action: "goto_question", targetId: "target" }] }],
      },
      { id: "p2", questions: [text("before"), text("target")] },
    ]);
    assert.equal(traceSurvey(form, { q1: 8 }).questions.find((item) => item.id === "before").status, "hidden");
    assert.equal(traceSurvey(form, { q1: 3 }).questions.find((item) => item.id === "before").status, "visible");
    assert.equal(traceSurvey(form, {}).questions.find((item) => item.id === "before").status, "visible");
  });

  it("contains nie ukrywa pytań przed celem", () => {
    const form = survey([
      {
        id: "p1",
        questions: [{ ...text("q1"), logic: [{ id: "has", operator: "contains", value: "tak", action: "goto_question", targetId: "target" }] }],
      },
      { id: "p2", questions: [text("before"), text("target")] },
    ]);
    const trace = traceSurvey(form, { q1: "tak jest" });
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1", "p2"]);
    assert.equal(trace.questions.find((item) => item.id === "before").status, "visible");
    assert.match(adaptSurvey(form).pages[0].jumps[0].legacyNote, /nie da się odwrócić/);
  });

  it("skok do pytania na tej samej stronie jest pomijany", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          {
            ...choice("q1"),
            logic: [
              { id: "same", operator: "selected", value: "a", action: "goto_question", targetId: "q2" },
              { id: "done", operator: "selected", value: "a", action: "end", targetId: "" },
            ],
          },
          text("q2"),
        ],
      },
      { id: "p2", questions: [text("q3")] },
    ]);
    const trace = traceSurvey(form, { q1: "a" });
    assert.equal(trace.loop, false);
    assert.equal(trace.end.id, "complete");
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1"]);
    assert.equal(trace.questions.find((item) => item.id === "q2").status, "visible");
    assert.equal(adaptSurvey(form).pages[0].jumps[0].target.type, "legacy");
  });
});

describe("zapis i regresja", () => {
  it("ankieta bez logiki przechodzi wszystkie strony", () => {
    const form = survey([
      { id: "p1", questions: [{ ...text("q1"), required: true }] },
      { id: "p2", questions: [choice("q2")] },
      { id: "p3", questions: [text("q3")] },
    ]);
    const empty = walkSurvey(form, {}, [{ pageId: "p1" }, { pageId: "p2" }, { pageId: "p3" }]);
    assert.equal(empty.ok, false);
    assert.equal(empty.error, "chrome.fill_required");
    const answers = { q1: "ok", q2: "a", q3: "" };
    const trace = traceSurvey(form, answers);
    const walked = walkSurvey(form, answers, trace.path);
    assert.equal(walked.ok, true);
    assert.deepEqual(walked.path, trace.path);
    assert.deepEqual(walked.visibleIds, trace.visibleIds);
    assert.deepEqual(trace.path.map((step) => step.pageId), ["p1", "p2", "p3"]);
    assert.deepEqual(trace.visibleIds, ["q1", "q2", "q3"]);
    assert.equal(trace.end.id, "complete");
    assert.equal(isFilled(form.pages[0].questions[0], ""), false);
  });

  it("ukryte wymagane pytanie nie blokuje wysyłki i znika z odpowiedzi", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          choice("q1"),
          {
            ...text("q2", { required: true }),
            displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] },
          },
        ],
      },
    ]);
    const answers = { q1: "b", q2: "zostawione" };
    const trace = traceSurvey(form, answers);
    const walked = walkSurvey(form, answers, trace.path);
    assert.equal(walked.ok, true);
    assert.deepEqual(walked.visibleIds, ["q1"]);
    assert.deepEqual(trace.answers, { q1: "b" });
    assert.deepEqual(walked.path, trace.path);
  });

  it("zdanie nie pokazuje id, a zapis przenosi starą regułę", () => {
    const form = {
      pages: [
        {
          id: "p1",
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
    };
    const sentence = describeCondition(
      {
        op: "and",
        clauses: [
          { source: { type: "question", id: "q-secret" }, operator: "in", value: ["opt_a", "opt_b"] },
          { source: { type: "question", id: "q-nps" }, operator: "lt", value: 7 },
          { source: { type: "question", id: "gone-id" }, operator: "answered" },
        ],
      },
      form
    );
    assert.match(sentence, /Q1\. Czy korzystasz jest jedną z Tak, Nie oraz Q2\. NPS jest mniejsze niż 7 oraz usunięte pytanie ma odpowiedź/);
    assert.equal(sentence.includes("q-secret"), false);
    assert.equal(sentence.includes("opt_a"), false);
    assert.equal(sentence.includes("gone-id"), false);
    const hidden = explainQuestion(
      form,
      { id: "q2", type: "short_text", title: "Dalej", displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q-secret" }, operator: "in", value: ["opt_a"] }] } },
      "hidden",
      { "q-secret": "opt_a" }
    );
    assert.match(hidden, /Ukryte, bo Q1\. Czy korzystasz = Tak\. Warunek: Q1\. Czy korzystasz jest jedną z Tak/);
    assert.equal(hidden.includes("opt_a"), false);

    const saved = normalizePages([
      {
        id: "p1",
        questions: [
          {
            id: "q1",
            type: "single",
            title: "Czy korzystasz",
            options: [
              { id: "tak", label: "Tak" },
              { id: "nie", label: "Nie" },
            ],
            logic: [{ id: "r1", operator: "selected", value: "tak", action: "end", targetId: "" }],
          },
        ],
      },
      {
        id: "p2",
        questions: [
          {
            id: "q2",
            type: "short_text",
            title: "Doprecyzuj",
            displayCondition: { op: "and", clauses: [{ id: "c1", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] }] },
          },
        ],
      },
    ]);
    assert.equal(saved.ok, true);
    assert.equal(saved.pages[0].jumps[0].target.id, "complete");
    assert.equal(saved.pages[0].questions[0].logic, undefined);
    assert.equal(saved.pages[1].questions[0].displayCondition.clauses[0].value[0], "tak");
  });

  it("zmiana kolejności psuje regułę patrzącą w przód, nie jej zapis", () => {
    const condition = { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: ["a"] }] };
    const ordered = survey([{ id: "p1", questions: [choice("q1"), { ...text("q2"), displayCondition: condition }] }]);
    const reversed = survey([{ id: "p1", questions: [{ ...text("q2"), displayCondition: condition }, choice("q1")] }]);
    assert.equal(traceSurvey(ordered, { q1: "a" }).questions.find((item) => item.id === "q2").status, "visible");
    assert.equal(traceSurvey(reversed, { q1: "a" }).questions.find((item) => item.id === "q2").status, "hidden");
    assert.equal(reversed.pages[0].questions[0].displayCondition.clauses[0].source.id, "q1");
  });
});

describe("zmienne", () => {
  it("pole ukryte bierze wartość z parametru, a puste nie jest brakującą zmienną", () => {
    const form = {
      variables: [{ id: "segment", type: "hidden", name: "Segment", param: "src" }],
      pages: [
        {
          id: "p1",
          questions: [
            text("q1", { displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "segment" }, operator: "eq", value: "premium" }] } }),
            text("q2", { displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "segment" }, operator: "not_answered" }] } }),
          ],
        },
      ],
    };
    assert.equal(traceSurvey(form, {}, { params: { src: "Premium" } }).questions[0].status, "visible");
    assert.equal(traceSurvey(form, {}, { params: { src: "Premium" } }).questions[1].status, "hidden");
    assert.equal(traceSurvey(form, {}, { params: { other: "x" } }).questions[0].status, "hidden");
    assert.equal(traceSurvey(form, {}, {}).questions[1].status, "visible");
  });

  it("score liczy tylko widoczne odpowiedzi, a przypisanie bierze pierwszy wynik", () => {
    const form = {
      variables: [
        {
          id: "punkty",
          type: "score",
          name: "Punkty",
          points: [
            { questionId: "q1", optionId: "a", points: 1 },
            { questionId: "q1", optionId: "b", points: 2 },
          ],
        },
        {
          id: "poziom",
          type: "assign",
          name: "Poziom",
          cases: [
            { when: { op: "and", clauses: [{ source: { type: "variable", id: "punkty" }, operator: "gte", value: 2 }] }, value: "wysoki" },
            { when: { op: "and", clauses: [{ source: { type: "variable", id: "punkty" }, operator: "gte", value: 0 }] }, value: "niski" },
          ],
          fallback: "brak",
        },
      ],
      pages: [
        {
          id: "p1",
          questions: [
            choice("q1"),
            text("q2", { displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "poziom" }, operator: "eq", value: "wysoki" }] } }),
          ],
        },
      ],
    };
    assert.equal(traceSurvey(form, { q1: "b" }).questions.find((item) => item.id === "q2").status, "visible");
    const rated = {
      variables: [{ id: "punkty", type: "score", name: "Punkty", points: [{ questionId: "nps", optionId: "9", points: 2 }, { questionId: "ocena", optionId: "5", points: 1 }] }],
      pages: [{ id: "p1", questions: [{ id: "nps", type: "nps", title: "NPS" }, { id: "ocena", type: "rating", title: "Ocena", settings: { max: 5 } }] }],
    };
    assert.equal(traceSurvey(rated, { nps: 9, ocena: 5 }).variables.punkty, 3);
    assert.equal(traceSurvey(rated, { nps: 8, ocena: 5 }).variables.punkty, 1);
    assert.equal(traceSurvey(form, { q1: "a" }).questions.find((item) => item.id === "q2").status, "hidden");
    assert.equal(traceSurvey(form, { q1: "b" }).variables.poziom, "wysoki");

    const hiddenSource = {
      ...form,
      pages: [
        {
          id: "p1",
          questions: [
            { ...choice("q1"), displayCondition: { op: "and", clauses: [{ source: { type: "question", id: "q1" }, operator: "in", value: [] }] } },
            text("q2", { displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "punkty" }, operator: "gte", value: 1 }] } }),
          ],
        },
      ],
    };
    assert.equal(traceSurvey(hiddenSource, { q1: "b" }).variables.punkty, 0);
    assert.equal(traceSurvey(hiddenSource, { q1: "b" }).questions.find((item) => item.id === "q2").status, "hidden");
  });

  it("nierozstrzygnięte późniejsze pytanie liczy się jak puste", () => {
    const form = {
      variables: [
        {
          id: "brama",
          type: "assign",
          name: "Brama",
          cases: [{ when: { op: "and", clauses: [{ source: { type: "question", id: "q2" }, operator: "not_in", value: ["nie"] }] }, value: "otwarte" }],
          fallback: "zamknięte",
        },
      ],
      pages: [
        {
          id: "p1",
          questions: [
            text("q1", { displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "brama" }, operator: "eq", value: "otwarte" }] } }),
            choice("q2", ["tak", "nie"]),
          ],
        },
      ],
    };
    assert.equal(traceSurvey(form, { q2: "nie" }).questions.find((item) => item.id === "q1").status, "visible");
    const after = {
      ...form,
      pages: [
        {
          id: "p1",
          questions: [
            choice("q2", ["tak", "nie"]),
            text("q1", { displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "brama" }, operator: "eq", value: "otwarte" }] } }),
          ],
        },
      ],
    };
    assert.equal(traceSurvey(after, { q2: "nie" }).questions.find((item) => item.id === "q1").status, "hidden");
  });
});

describe("atrybut kontaktu", () => {
  const form = survey([
    {
      id: "p1",
      questions: [
        text("q1", {
          displayCondition: {
            op: "and",
            clauses: [{ source: { type: "attribute", id: "miasto" }, operator: "eq", value: "Kraków" }],
          },
        }),
      ],
    },
  ]);

  it("pokazuje pytanie tylko przy zgodnym atrybucie", () => {
    assert.equal(traceSurvey(form, {}, { attributes: { miasto: "Kraków" } }).questions[0].status, "visible");
    assert.equal(traceSurvey(form, {}, { attributes: { miasto: "kraków" } }).questions[0].status, "visible");
    assert.equal(traceSurvey(form, {}, { attributes: { miasto: "Gdańsk" } }).questions[0].status, "hidden");
    assert.equal(traceSurvey(form, {}, { attributes: {} }).questions[0].status, "hidden");
  });

  it("pusty atrybut spełnia tylko warunek braku", () => {
    const empty = survey([
      {
        id: "p1",
        questions: [
          text("q1", {
            displayCondition: {
              op: "and",
              clauses: [{ source: { type: "attribute", id: "firma" }, operator: "not_answered", value: "" }],
            },
          }),
        ],
      },
    ]);
    assert.equal(traceSurvey(empty, {}, { attributes: {} }).questions[0].status, "visible");
    assert.equal(traceSurvey(empty, {}, { attributes: { firma: "Acme" } }).questions[0].status, "hidden");
  });
});
