import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DUMMY_MAX_COUNT, responseDrafts, sampleResponse } from "./dummy.js";
import { walkSurvey } from "./logic.js";
import { maxDiffComplete } from "./maxdiff.js";

function choice(id, labels, extra = {}) {
  return {
    id,
    type: "single",
    title: extra.title || id,
    required: extra.required !== false,
    options: labels.map((label) => ({ id: label, label })),
    ...(extra.displayCondition ? { displayCondition: extra.displayCondition } : {}),
  };
}

function text(id, extra = {}) {
  return {
    id,
    type: extra.type || "short_text",
    title: extra.title || id,
    required: Boolean(extra.required),
    options: [],
    ...(extra.displayCondition ? { displayCondition: extra.displayCondition } : {}),
  };
}

function when(questionId, optionId) {
  return { op: "and", clauses: [{ id: "c1", source: { type: "question", id: questionId }, operator: "in", value: [optionId] }] };
}

function survey(questions) {
  return { pages: [{ id: "p1", questions }] };
}

function lcg(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const pool = ["krótko", "trochę dłużej", "konkretnie", "inaczej niż zwykle"];

describe("losowe wypełnienia", () => {
  it("zawsze wypełnia obowiązkowe, a nieobowiązkowe czasem pomija", () => {
    const form = survey([
      choice("q1", ["tak", "nie"], { required: true }),
      text("q2", { required: false, title: "Komentarz" }),
    ]);
    let empty = 0;
    for (let index = 0; index < 60; index += 1) {
      const sample = sampleResponse(form, { q2: pool }, lcg(index + 1));
      assert.equal(sample.ok, true);
      assert.ok(sample.answers.q1 === "tak" || sample.answers.q1 === "nie");
      if (!Object.prototype.hasOwnProperty.call(sample.answers, "q2")) empty += 1;
      else assert.ok(pool.includes(sample.answers.q2));
    }
    assert.ok(empty > 0);
    assert.ok(empty < 60);
  });

  it("bierze pytania otwarte tylko z puli i ukrywa pytanie zależne od odpowiedzi", () => {
    const form = survey([
      choice("q1", ["tak", "nie"], { required: true }),
      text("q2", { required: true, title: "Dlaczego", displayCondition: when("q1", "tak") }),
    ]);
    const hidden = sampleResponse(form, { q2: pool }, () => 0.99);
    assert.equal(hidden.ok, true);
    assert.equal(hidden.answers.q1, "nie");
    assert.equal(Object.prototype.hasOwnProperty.call(hidden.answers, "q2"), false);
    assert.equal(walkSurvey(form, hidden.answers, hidden.path).ok, true);

    const shown = sampleResponse(form, { q2: pool }, () => 0);
    assert.equal(shown.ok, true);
    assert.equal(shown.answers.q1, "tak");
    assert.equal(shown.answers.q2, pool[0]);
    assert.equal(walkSurvey(form, shown.answers, shown.path).ok, true);
  });

  it("zostawia puste nagranie i plik, a zamknięte pytania są kompletne", () => {
    const matrix = {
      id: "mx",
      type: "matrix",
      title: "Ocena",
      required: true,
      rows: [
        { id: "r1", label: "Smak" },
        { id: "r2", label: "Cena" },
      ],
      columns: [
        { id: "c1", label: "Słabo" },
        { id: "c2", label: "Dobrze" },
      ],
    };
    const maxdiff = {
      id: "md",
      type: "maxdiff",
      title: "Cechy",
      required: true,
      options: ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, label: id })),
      settings: { perSet: 3 },
    };
    const form = survey([
      { id: "file", type: "file", title: "Plik", required: true },
      { id: "audio", type: "audio", title: "Głos", required: true },
      { id: "note", type: "text", title: "Wstęp", required: false },
      matrix,
      maxdiff,
      { id: "mail", type: "email", title: "E-mail", required: true },
      { id: "n", type: "number", title: "Liczba", required: true, settings: { min: 5, max: 7 } },
    ]);
    const sample = sampleResponse(form, {}, lcg(7));
    assert.equal(sample.ok, true);
    assert.equal(sample.answers.file, undefined);
    assert.equal(sample.answers.audio, undefined);
    assert.equal(sample.answers.note, undefined);
    assert.ok(sample.answers.mx.r1);
    assert.ok(sample.answers.mx.r2);
    assert.equal(maxDiffComplete(maxdiff, sample.answers.md), true);
    assert.match(sample.answers.mail, /@example\.com$/);
    assert.ok(sample.answers.n >= 5 && sample.answers.n <= 7);
  });

  it("losuje pola ukryte i otwiera pytania zależne od parametru", () => {
    const form = {
      variables: [{ id: "segment", type: "hidden", name: "Segment", param: "src" }],
      pages: [{
        id: "p1",
        questions: [
          choice("q1", ["tak", "nie"], { required: true }),
          text("q2", {
            required: true,
            title: "Dlaczego",
            displayCondition: { op: "and", clauses: [{ source: { type: "variable", id: "segment" }, operator: "eq", value: "premium" }] },
          }),
        ],
      }],
    };
    const shown = sampleResponse(form, { segment: ["premium", "free", "partner", "newsletter"], q2: pool }, () => 0);
    assert.equal(shown.ok, true);
    assert.equal(shown.params.src, "premium");
    assert.equal(shown.answers.q2, pool[0]);
    assert.equal(walkSurvey(form, shown.answers, shown.path, { params: shown.params }).ok, true);

    let cursor = 0;
    const pickSecond = () => {
      cursor += 1;
      return cursor === 1 ? 0.3 : 0;
    };
    const other = sampleResponse(form, { segment: ["premium", "free", "partner", "newsletter"], q2: pool }, pickSecond);
    assert.equal(other.ok, true);
    assert.equal(other.params.src, "free");
    assert.equal(other.answers.q2, undefined);

    const seeded = responseDrafts(form, { q2: pool }, 1, () => 0);
    assert.equal(seeded.ok, true);
    assert.equal(seeded.drafts[0].params.src, "premium");
    assert.equal(sampleResponse({
      variables: [{ id: "segment", type: "hidden", name: "Źródło", param: "src" }],
      pages: [{ id: "p1", questions: [choice("q1", ["tak"], { required: true })] }],
    }, {}, () => 0).ok, false);
  });

  it("bez zakresu kończy wypełnienie w chwili losowania", () => {
    const form = survey([choice("q1", ["tak"], { required: true })]);
    const before = Date.now();
    const drafted = responseDrafts(form, {}, 1, () => 0);
    const after = Date.now();
    assert.equal(drafted.ok, true);
    const completed = drafted.drafts[0].completedAt.getTime();
    assert.ok(completed >= before && completed <= after);
    assert.equal(drafted.drafts[0].startedAt.getTime(), completed - drafted.drafts[0].durationMs);
  });

  it("rozrzuca zakończenie w podanym zakresie dat", () => {
    const form = survey([choice("q1", ["tak"], { required: true })]);
    const drafted = responseDrafts(form, {}, 8, lcg(7), { from: "2026-03-01", to: "2026-03-10" });
    assert.equal(drafted.ok, true);
    const start = new Date(2026, 2, 1, 0, 0, 0, 0).getTime();
    const end = new Date(2026, 2, 10, 23, 59, 59, 999).getTime();
    const stamps = drafted.drafts.map((draft) => {
      const completed = draft.completedAt.getTime();
      assert.ok(completed >= start && completed <= end);
      assert.equal(draft.startedAt.getTime(), completed - draft.durationMs);
      return completed;
    });
    assert.ok(new Set(stamps).size > 1);
  });

  it("odrzuca liczbę powyżej limitu oraz zakres z jedną datą albo odwróconymi końcami", () => {
    const form = survey([choice("q1", ["tak"], { required: true })]);
    assert.equal(responseDrafts(form, {}, DUMMY_MAX_COUNT + 1, () => 0).ok, false);
    assert.equal(responseDrafts(form, {}, 1, () => 0, { from: "2026-01-01" }).ok, false);
    assert.equal(responseDrafts(form, {}, 1, () => 0, { to: "2026-01-01" }).ok, false);
    assert.equal(responseDrafts(form, {}, 1, () => 0, { from: "2026-02-01", to: "2026-01-01" }).ok, false);
    assert.equal(responseDrafts(form, {}, 1, () => 0, { from: "2026-02-31", to: "2026-03-01" }).ok, false);
  });

  it("zapisuje probe jako wypowiedź i oznacza źródło danych testowych", () => {
    const form = survey([text("q1", { type: "probe", required: true, title: "Opowiedz" })]);
    const drafted = responseDrafts(form, { q1: pool }, 2, () => 0.4);
    assert.equal(drafted.ok, true);
    assert.equal(drafted.drafts.length, 2);
    for (const draft of drafted.drafts) {
      assert.equal(draft.source, "dummy");
      assert.equal(draft.answers[0].value.turns[0].role, "respondent");
      assert.ok(pool.includes(draft.answers[0].value.turns[0].text));
    }
  });
});
