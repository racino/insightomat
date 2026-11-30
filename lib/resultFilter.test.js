import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyQuestionFilter,
  bindClauses,
  cleanCriteria,
  parseClauses,
  readFilters,
  responseQuestionQuery,
  writeFilters,
} from "./resultFilter.js";

function survey() {
  return {
    pages: [
      {
        id: "p",
        questions: [
          { id: "q", type: "single", title: "Wybór", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] },
          { id: "m", type: "multi", title: "Wiele", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] },
          { id: "n", type: "nps", title: "NPS", options: [] },
          { id: "t", type: "short_text", title: "Tekst", options: [] },
          { id: "d", type: "date", title: "Data", options: [] },
          { id: "p1", type: "probe", title: "Pogłębienie", options: [] },
          { id: "mx", type: "matrix", title: "Macierz", rows: [{ id: "r1" }, { id: "r2" }], options: [] },
          { id: "rank", type: "ranking", title: "Ranking", options: [{ id: "a" }, { id: "b" }, { id: "c" }] },
          { id: "file", type: "file", title: "Plik", options: [] },
          { id: "au", type: "audio", title: "Audio", options: [] },
          { id: "br", type: "branch", title: "Oddział", options: [{ id: "store-1", label: "Sklep" }] },
          {
            id: "md",
            type: "maxdiff",
            title: "MaxDiff",
            options: [
              { id: "a", label: "A" },
              { id: "b", label: "B" },
              { id: "c", label: "C" },
              { id: "d", label: "D" },
            ],
          },
        ],
      },
    ],
  };
}

function clause(id, operator, value = "") {
  return { source: { type: "question", id }, operator, value };
}

describe("filtry wyników", () => {
  it("odrzuca zły JSON i nadmiar warunków", () => {
    assert.equal(readFilters({ clauses: "{", collector: "abc" }).dropped, 1);
    assert.deepEqual(readFilters({ clauses: "{" }).clauses, []);
    const many = Array.from({ length: 13 }, (_, index) => clause(`q${index}`, "answered"));
    const parsed = parseClauses(many);
    assert.equal(parsed.clauses.length, 12);
    assert.equal(parsed.dropped, 1);
    assert.equal(parseClauses([{ source: { type: "variable", id: "v" }, operator: "eq", value: "a" }]).dropped, 1);
  });

  it("zapisuje kryteria w adresie i odczytuje je z powrotem", () => {
    const filters = {
      collector: "a".repeat(24),
      from: "2026-01-01",
      to: "2026-01-31",
      op: "or",
      clauses: [clause("q", "eq", 3)],
      saved: "b".repeat(24),
    };
    const again = readFilters(Object.fromEntries(writeFilters(filters)));
    assert.equal(again.op, "or");
    assert.equal(again.collector, filters.collector);
    assert.equal(again.saved, filters.saved);
    assert.deepEqual(again.clauses, filters.clauses);
    assert.equal(writeFilters({ ...filters, op: "and" }).get("op"), null);
    assert.equal(writeFilters({ saved: "nie" }).get("saved"), null);
  });

  it("przy zapisie wymaga poprawnych warunków", () => {
    const form = survey();
    assert.equal(cleanCriteria(form, {}).error, "Podaj kryteria filtra");
    assert.equal(cleanCriteria(form, { collector: "nie" }).error, "Wybierz zbieranie");
    assert.match(cleanCriteria(form, { from: "2026-02-01", to: "2026-01-01" }).error, /późniejsza/);
    assert.equal(cleanCriteria(form, { clauses: [clause("q", "in", ["gone"])] }).error, "Warunek nie pasuje do pytań ankiety");
    const id = "a".repeat(24);
    assert.equal(cleanCriteria(form, { collector: id }).criteria.collector, id);
    const saved = cleanCriteria(form, { op: "or", clauses: [clause("q", "in", ["b", "a", "b"])] });
    assert.deepEqual(saved.criteria.clauses[0].value, ["b", "a"]);
    assert.equal(saved.criteria.op, "or");
  });

  it("buduje zapytanie dla każdego typu pytania", () => {
    const form = survey();
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("q", "in", ["a", "b"])] }), {
      answers: { $elemMatch: { questionId: "q", value: { $in: ["a", "b"] } } },
    });
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("m", "not_in", ["a"])] }), {
      $nor: [{ answers: { $elemMatch: { questionId: "m", value: { $in: ["a"] } } } }],
    });
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("n", "between", [1, 8])] }), {
      answers: { $elemMatch: { questionId: "n", value: { $type: "number", $gte: 1, $lte: 8 } } },
    });
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("t", "contains", "a.b+")] }), {
      answers: { $elemMatch: { questionId: "t", value: { $regex: "a\\.b\\+", $options: "i" } } },
    });
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("d", "gte", "2026-05-01")] }), {
      answers: { $elemMatch: { questionId: "d", value: { $regex: "^\\d{4}-\\d{2}-\\d{2}", $gte: "2026-05-01" } } },
    });
    const probe = responseQuestionQuery(form, { clauses: [clause("p1", "contains", "Kot")] });
    assert.equal(probe.$expr.$gte[0].$indexOfCP[1], "kot");
    assert.equal(probe.$expr.$gte[0].$indexOfCP[0].$let.vars.answer.$first.$filter.cond.$eq[1], "p1");
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("mx", "answered")] }), {
      answers: {
        $elemMatch: {
          questionId: "mx",
          value: { $type: "object" },
          "value.r1": { $exists: true, $nin: [null, ""] },
          "value.r2": { $exists: true, $nin: [null, ""] },
        },
      },
    });
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("rank", "answered")] }), {
      answers: { $elemMatch: { questionId: "rank", value: { $all: ["a", "b", "c"], $size: 3 } } },
    });
    const file = responseQuestionQuery(form, { clauses: [clause("file", "not_answered")] });
    assert.equal(file.$nor[0].answers.$elemMatch.questionId, "file");
    assert.match(file.$nor[0].answers.$elemMatch.value.$elemMatch.key.$regex, /insightomat\/files/);
    const audio = responseQuestionQuery(form, { clauses: [clause("au", "answered")] });
    assert.match(audio.answers.$elemMatch["value.key"].$regex, /insightomat\/media/);
    assert.deepEqual(responseQuestionQuery(form, { clauses: [clause("br", "in", ["store-1"])] }), {
      answers: { $elemMatch: { questionId: "br", value: { $in: ["store-1"] } } },
    });
    const maxdiff = responseQuestionQuery(form, { clauses: [clause("md", "answered")] });
    assert.equal(maxdiff.$and[0].answers.$elemMatch.questionId, "md");
    assert.ok(maxdiff.$and[0].answers.$elemMatch.value.$size >= 1);
    assert.ok(maxdiff.$and[1].$expr);
  });

  it("łączy warunki i pomija usunięte pytanie", () => {
    const form = survey();
    const query = responseQuestionQuery(form, {
      op: "or",
      clauses: [clause("q", "in", ["a"]), clause("n", "gte", 9)],
    });
    assert.equal(query.$or.length, 2);
    assert.equal(query.$or[0].answers.$elemMatch.questionId, "q");
    assert.equal(query.$or[1].answers.$elemMatch.value.$gte, 9);
    assert.deepEqual(
      responseQuestionQuery(form, { clauses: [clause("missing", "answered"), clause("q", "in", ["a"])] }),
      { answers: { $elemMatch: { questionId: "q", value: { $in: ["a"] } } } }
    );
    assert.equal(bindClauses(form, [clause("missing", "answered")]).dropped, 1);
  });

  it("dokłada warunek do filtra daty", () => {
    const query = applyQuestionFilter(
      { surveyId: "s", teamId: "t", completedAt: { $gte: 1 } },
      survey(),
      { clauses: [clause("q", "in", ["a"])] }
    );
    assert.equal(query.surveyId, "s");
    assert.deepEqual(query.completedAt, { $gte: 1 });
    assert.equal(query.$and[0].answers.$elemMatch.questionId, "q");
  });
});
