import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publishBlock, rulesAffectedByQuestion, stripMatching, validateSurvey } from "./logicValidate.js";
import { normalizeVariables } from "./shape.js";

function choice(id, title = "Czy korzystasz") {
  return {
    id,
    type: "single",
    title,
    options: [
      { id: "tak", label: "Tak" },
      { id: "nie", label: "Nie" },
    ],
  };
}

function survey(pages, variables) {
  return { pages, variables };
}

function codes(result) {
  return result.map((item) => `${item.severity}:${item.code}`);
}

describe("walidacja reguł", () => {
  it("poprawna reguła nie zgłasza błędów", () => {
    const form = survey([
      { id: "p1", questions: [choice("q1")] },
      {
        id: "p2",
        questions: [
          {
            ...choice("q2", "Doprecyzuj"),
            displayCondition: { op: "and", clauses: [{ id: "c1", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] }] },
          },
        ],
      },
    ]);
    assert.deepEqual(validateSurvey(form), []);
    assert.equal(publishBlock(form), "");
  });

  it("brak pytania, opcji, skok wstecz i reguła legacy blokują publikację", () => {
    const form = survey([
      {
        id: "p1",
        jumps: [
          { id: "back", when: { op: "and", clauses: [{ id: "c1", source: { type: "question", id: "gone" }, operator: "answered" }] }, target: { type: "page", id: "p1" } },
          { id: "old", when: { op: "and", clauses: [{ id: "c2", source: { type: "question", id: "q1" }, operator: "in", value: ["brak"] }] }, target: { type: "legacy", id: "q1" } },
        ],
        questions: [choice("q1")],
      },
    ]);
    const result = validateSurvey(form);
    assert.ok(result.some((item) => item.code === "missing" && item.ruleId === "c1"));
    assert.ok(result.some((item) => item.code === "backward" && item.ruleId === "back"));
    assert.ok(result.some((item) => item.code === "legacy" && item.ruleId === "old"));
    assert.ok(result.some((item) => item.code === "missing" && /opcji/.test(item.message)));
    assert.equal(result.every((item) => item.severity !== "error" || item.pageId === "p1"), true);
    assert.match(publishBlock(form), /usuniętego pytania|późniejszej strony|nie jest obsługiwany|usuniętej opcji/);
  });

  it("źródło późniejsze niż pytanie jest błędem, a puste in tylko ostrzeżeniem", () => {
    const form = survey([
      {
        id: "p1",
        questions: [
          {
            ...choice("q1"),
            displayCondition: { op: "and", clauses: [{ id: "c1", source: { type: "question", id: "q2" }, operator: "in", value: ["tak"] }] },
          },
          {
            ...choice("q2"),
            displayCondition: { op: "and", clauses: [{ id: "c2", source: { type: "question", id: "q1" }, operator: "in", value: [] }] },
          },
        ],
      },
    ]);
    const result = validateSurvey(form);
    assert.ok(result.some((item) => item.severity === "error" && item.code === "forward" && item.questionId === "q1"));
    assert.ok(result.some((item) => item.severity === "warning" && item.code === "constant" && item.questionId === "q2"));
    assert.equal(result.some((item) => item.questionId === "q2" && item.severity === "error"), false);
  });

  it("rozłączne odpowiedzi i odpowiedź z jej brakiem są zawsze fałszywe", () => {
    const form = survey([
      { id: "p1", questions: [choice("q1")] },
      {
        id: "p2",
        questions: [
          {
            id: "q2",
            type: "short_text",
            title: "Komentarz",
            required: true,
            displayCondition: {
              op: "and",
              clauses: [
                { id: "a", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] },
                { id: "b", source: { type: "question", id: "q1" }, operator: "in", value: ["nie"] },
              ],
            },
          },
          {
            id: "q3",
            type: "short_text",
            title: "Drugie",
            displayCondition: {
              op: "and",
              clauses: [
                { id: "c", source: { type: "question", id: "q1" }, operator: "answered" },
                { id: "d", source: { type: "question", id: "q1" }, operator: "not_answered" },
              ],
            },
          },
        ],
      },
    ]);
    const result = validateSurvey(form);
    assert.equal(result.filter((item) => item.code === "constant").length, 2);
    assert.ok(result.some((item) => item.severity === "info" && item.code === "required_hidden" && item.questionId === "q2"));
    assert.equal(publishBlock(form), "");
  });

  it("zawsze prawdziwy skok oznacza następną stronę jako nieosiągalną", () => {
    const form = survey([
      {
        id: "p1",
        jumps: [
          {
            id: "j1",
            when: { op: "and", clauses: [{ id: "c1", source: { type: "question", id: "q1" }, operator: "not_in", value: [] }] },
            target: { type: "end", id: "complete" },
          },
        ],
        questions: [choice("q1")],
      },
      { id: "p2", questions: [{ id: "q2", type: "short_text", title: "Dalsze" }] },
    ]);
    const result = validateSurvey(form);
    assert.ok(result.some((item) => item.code === "constant" && item.ruleId === "j1"));
    assert.ok(result.some((item) => item.code === "unreachable" && item.pageId === "p2"));
    assert.equal(result.some((item) => item.severity === "error"), false);
  });

  it("brakująca zmienna bez wcześniejszego pytania jest ostrzeżeniem", () => {
    const alone = survey([
      {
        id: "p1",
        questions: [
          {
            id: "q1",
            type: "short_text",
            title: "Start",
            displayCondition: { op: "and", clauses: [{ id: "c1", source: { type: "variable", id: "gone" }, operator: "eq", value: "a" }] },
          },
        ],
      },
    ]);
    assert.deepEqual(codes(validateSurvey(alone)), ["warning:missing_variable"]);

    const later = survey([
      { id: "p1", questions: [choice("q1")] },
      {
        id: "p2",
        questions: [
          {
            id: "q2",
            type: "short_text",
            title: "Dalej",
            displayCondition: { op: "and", clauses: [{ id: "c1", source: { type: "variable", id: "gone" }, operator: "eq", value: "a" }] },
          },
        ],
      },
    ]);
    assert.ok(validateSurvey(later).some((item) => item.severity === "error" && item.code === "missing"));
  });

  it("głębsza grupa blokuje publikację", () => {
    const form = survey([
      { id: "p1", questions: [choice("q1")] },
      {
        id: "p2",
        questions: [
          {
            id: "q2",
            type: "short_text",
            title: "Dalej",
            displayCondition: {
              op: "and",
              clauses: [{ op: "or", clauses: [{ op: "and", clauses: [{ id: "c1", source: { type: "question", id: "q1" }, operator: "answered" }] }] }],
            },
          },
        ],
      },
    ]);
    assert.equal(validateSurvey(form)[0].code, "deep");
    assert.match(publishBlock(form), /zagnieżdżenie/);
  });

  it("usunięcie źródła kasuje klauzulę i skok bez warunków", () => {
    const pages = [
      { id: "p1", questions: [choice("q1")] },
      {
        id: "p2",
        jumps: [
          {
            id: "j1",
            when: { op: "and", clauses: [{ id: "c1", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] }] },
            target: { type: "end", id: "screenout" },
          },
        ],
        questions: [
          {
            id: "q2",
            type: "short_text",
            title: "Dalej",
            displayCondition: {
              op: "or",
              clauses: [
                { id: "keep", source: { type: "question", id: "q1" }, operator: "not_answered" },
                { id: "drop", source: { type: "question", id: "q1" }, operator: "in", value: ["tak"] },
              ],
            },
          },
        ],
      },
    ];
    const affected = rulesAffectedByQuestion({ pages }, "q1");
    assert.deepEqual(affected.map((rule) => rule.ruleId).sort(), ["j1", "q2:display"]);
    const stripped = stripMatching(pages, (clause) => clause.operator === "in");
    assert.equal(stripped.removedJumps.length, 1);
    assert.equal(stripped.pages[1].jumps, undefined);
    assert.deepEqual(stripped.pages[1].questions[0].displayCondition.clauses.map((clause) => clause.id), ["keep"]);
    assert.equal(pages[1].jumps.length, 1);
  });

  it("score bez opcji blokuje publikację, a wcześniejsza zmienna jest dozwolona", () => {
    const broken = survey(
      [{ id: "p1", questions: [choice("q1")] }],
      [
        { id: "punkty", type: "score", name: "Punkty", points: [{ questionId: "q1", optionId: "brak", points: 1 }] },
        {
          id: "poziom",
          type: "assign",
          name: "Poziom",
          cases: [{ id: "c1", when: { op: "and", clauses: [{ id: "a", source: { type: "variable", id: "punkty" }, operator: "gte", value: 1 }] }, value: "tak" }],
        },
      ]
    );
    const result = validateSurvey(broken);
    assert.ok(result.some((item) => item.severity === "error" && item.code === "missing" && item.ruleId === "punkty"));
    const rated = survey(
      [{ id: "p1", questions: [{ id: "nps", type: "nps", title: "NPS" }, { id: "ocena", type: "rating", title: "Ocena", settings: { max: 5 } }] }],
      [{ id: "skala", type: "score", name: "Skala", points: [{ questionId: "nps", optionId: "10", points: 1 }, { questionId: "ocena", optionId: "9", points: 1 }] }],
    );
    const ratedIssues = validateSurvey(rated);
    assert.equal(ratedIssues.some((item) => item.questionId === "nps"), false);
    assert.ok(ratedIssues.some((item) => item.questionId === "ocena" && item.code === "missing"));
    assert.equal(result.some((item) => item.code === "forward"), false);

    const later = survey(
      [{ id: "p1", questions: [choice("q1")] }],
      [
        {
          id: "brama",
          type: "assign",
          name: "Brama",
          cases: [{ id: "c1", when: { op: "and", clauses: [{ id: "a", source: { type: "variable", id: "poziom" }, operator: "eq", value: "a" }] }, value: "x" }],
        },
        { id: "poziom", type: "hidden", name: "Poziom", param: "src" },
      ]
    );
    assert.ok(validateSurvey(later).some((item) => item.code === "forward"));
    assert.deepEqual(normalizeVariables([{ id: "segment", type: "hidden", name: "Segment", param: "src" }, { name: "" }]).map((item) => item.param), ["src"]);
  });

  it("znacznik późniejszego pytania blokuje publikację, a wcześniejszego nie", () => {
    const form = survey([
      { id: "p1", questions: [{ ...choice("q1"), title: "Wcześniej {{q:q2}}" }] },
      { id: "p2", questions: [choice("q2", "Później {{q:q1}} i {{imie}}")] },
    ]);
    const result = validateSurvey(form);
    assert.ok(result.some((item) => item.severity === "error" && item.code === "forward" && item.questionId === "q1"));
    assert.equal(result.some((item) => item.questionId === "q2" && item.code === "forward"), false);
    assert.equal(publishBlock(form).includes("późniejsze"), true);
  });
});
