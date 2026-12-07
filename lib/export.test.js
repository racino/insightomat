import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { responseColumns, responseValues } from "./export.js";

function rowOf(columns, values) {
  return Object.fromEntries(columns.map((column, index) => [column, values[index]]));
}

describe("surowe kolumny odpowiedzi", () => {
  it("rozdziela macierz, wybór wielokrotny, ranking i pogłębienie", () => {
    const survey = {
      title: "Badanie",
      pages: [{
        id: "p1",
        questions: [
          {
            id: "m",
            type: "matrix",
            title: "Ocena",
            rows: [{ id: "r1", label: "Cena" }, { id: "r2", label: "Jakość" }],
            columns: [{ id: "c1", label: "1" }, { id: "c2", label: "5" }],
          },
          {
            id: "many",
            type: "multi",
            title: "Kanały",
            options: [{ id: "a", label: "Mail" }, { id: "b", label: "Telefon" }],
          },
          {
            id: "rank",
            type: "ranking",
            title: "Priorytet",
            options: [{ id: "x", label: "Czas" }, { id: "y", label: "Koszt" }],
          },
          {
            id: "probe",
            type: "probe",
            title: "Dlaczego",
            settings: { maxFollowups: 1, topicsEnabled: true, topics: [{ id: "t1", name: "Cena" }] },
          },
          {
            id: "voice",
            type: "audio",
            title: "Nagranie",
            settings: {
              transcript: true,
              summary: true,
              topicsEnabled: true,
              topics: [{ id: "t2", name: "Hałas" }],
            },
          },
        ],
      }],
    };
    const response = {
      completedAt: "2026-11-29T12:00:00Z",
      startedAt: "2026-11-29T12:00:00Z",
      collectorId: "c",
      answers: [
        { questionId: "m", value: { r1: "c2", r2: "c1" }, display: "Cena: 5; Jakość: 1" },
        { questionId: "many", value: ["b"], display: "Telefon" },
        { questionId: "rank", value: ["y", "x"], display: "Koszt > Czas" },
        {
          questionId: "probe",
          value: {
            turns: [
              { role: "respondent", text: "ok" },
              { role: "agent", text: "Dlaczego?" },
              { role: "respondent", text: "Bo tanio" },
            ],
            summary: "Wybrał cenę",
          },
          analysis: { status: "ready", topics: [{ id: "t1", name: "Cena", mentioned: true, score: 0.4 }] },
        },
        {
          questionId: "voice",
          value: { key: "nagranie", durationMs: 12500 },
          analysis: {
            status: "ready",
            transcript: "było głośno",
            summary: "Hałas w lokalu",
            topics: [{ id: "t2", name: "Hałas", mentioned: true, score: -0.6 }],
          },
        },
      ],
    };
    const columns = responseColumns(survey, [], []);
    const values = responseValues(response, survey, new Map([["c", "Link"]]), [], []);
    assert.equal(columns.length, values.length);
    const row = rowOf(columns, values);
    assert.equal(row["Ocena — Cena"], 5);
    assert.equal(row["Ocena — Jakość"], 1);
    assert.equal(row["Kanały — Mail"], "");
    assert.equal(row["Kanały — Telefon"], 1);
    assert.equal(row["Priorytet — Koszt"], 1);
    assert.equal(row["Priorytet — Czas"], 2);
    assert.equal(row.Dlaczego, "ok");
    assert.equal(row["Dlaczego — question 1"], "Dlaczego?");
    assert.equal(row["Dlaczego — follow-up 1"], "Bo tanio");
    assert.equal(row["Dlaczego — Summary"], "Wybrał cenę");
    assert.equal(row["Dlaczego — Sentiment — Cena"], 0.4);
    assert.equal(row["Dlaczego — Analysis"], "Ready");
    assert.equal(row.Nagranie, 13);
    assert.equal(row["Nagranie — Transcript"], "było głośno");
    assert.equal(row["Nagranie — AI summary"], "Hałas w lokalu");
    assert.equal(row["Nagranie — Sentiment — Hałas"], -0.6);
    assert.equal(row["Nagranie — Analysis"], "Ready");
  });
});
