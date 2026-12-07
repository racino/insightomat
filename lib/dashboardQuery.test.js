import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allowedViz,
  dayKey,
  defaultViz,
  normalizeWidget,
  resolveRange,
  runDashboardQuery,
  widgetSize,
} from "./dashboardQuery.js";

function row(extra = {}) {
  return {
    surveyId: "s1",
    collectorId: "c1",
    locale: "pl",
    completedAt: new Date(2026, 10, 2, 12),
    durationMs: 0,
    params: {},
    attributes: {},
    answers: [],
    ...extra,
  };
}

const catalog = {
  surveys: [{ id: "s1", title: "Badanie" }],
  questions: [
    { id: "nps", surveyId: "s1", type: "nps", title: "Polecanie", options: [], topics: [] },
    { id: "choice", surveyId: "s1", type: "single", title: "Zadowolenie", options: [{ id: "tak", label: "Tak" }, { id: "nie", label: "Nie" }], topics: [] },
  ],
  params: [{ id: "src" }],
  attributes: [{ id: "region" }],
  branchFields: [
    { id: "name", label: "Nazwa" },
    { id: "city", label: "Miasto" },
  ],
  collectors: [{ id: "c1", surveyId: "s1" }],
};

const context = {
  surveys: [{
    id: "s1",
    title: "Badanie",
    questions: [
      { id: "nps", type: "nps", title: "Polecanie", options: [], topics: [], settings: {} },
      { id: "choice", type: "single", title: "Zadowolenie", options: [{ id: "tak", label: "Tak" }, { id: "nie", label: "Nie" }], topics: [], settings: {} },
      { id: "branch", type: "branch", title: "Oddział", options: [], topics: [], settings: {} },
      { id: "open", type: "probe", title: "Opinia", options: [], topics: [{ id: "t1", name: "Czas" }, { id: "t2", name: "Cena" }], settings: {} },
    ],
  }],
  collectors: [{ id: "c1", name: "Link" }],
  branches: [
    { id: "b1", name: "Centrum", city: "Kraków", street: "Rynek", postalCode: "30-001", cells: { Region: "Południe" } },
    { id: "b2", name: "Port", city: "Gdańsk", street: "", postalCode: "", cells: {} },
  ],
  locales: [{ id: "pl", label: "Polski" }],
};

function run(query, responses, previous = []) {
  return runDashboardQuery({ responses, previous, query, context, range: { preset: "all" } });
}

describe("zakres dashboardu", () => {
  it("liczy 30 dni i sąsiedni okres własnego zakresu", () => {
    const now = new Date(2026, 10, 30, 15);
    const month = resolveRange({ preset: "30d" }, now);
    assert.equal(dayKey(month.from), "2026-11-01");
    assert.equal(dayKey(month.to), "2026-11-30");
    const custom = resolveRange({ preset: "custom", from: "2026-11-10", to: "2026-11-12" }, now);
    assert.equal(dayKey(custom.previousFrom), "2026-11-07");
    assert.equal(dayKey(custom.previousTo), "2026-11-09");
    assert.equal(resolveRange({ preset: "all" }, now).previousFrom, null);
  });
});

describe("wykresy dashboardu", () => {
  it("grupuje liczbę odpowiedzi po polu ukrytym i porównuje z poprzednim okresem", () => {
    const responses = [
      row({ params: { src: "mail" } }),
      row({ params: { src: "sms" } }),
      row({ params: { src: "mail" } }),
    ];
    const result = run(
      { measure: { kind: "count" }, breakdown: { kind: "param", key: "src" }, filters: {} },
      responses,
      [row({ params: { src: "mail" } })],
    );
    assert.equal(result.empty, false);
    assert.equal(result.total, 3);
    assert.equal(result.previous, 1);
    assert.equal(result.items.find((item) => item.label === "mail").value, 2);
    assert.equal(result.items.find((item) => item.label === "sms").value, 1);
  });

  it("nie podstawia zera, gdy nikt nie odpowiedział", () => {
    const result = run({ measure: { kind: "count" }, breakdown: { kind: "none" }, filters: {} }, []);
    assert.equal(result.empty, true);
    assert.equal(result.total, null);
    assert.equal(result.previous, null);
  });

  it("łączy odpowiedź z miastem placówki", () => {
    const responses = [
      row({ answers: [{ questionId: "branch", type: "branch", value: "b1", display: "Centrum" }] }),
      row({ answers: [{ questionId: "branch", type: "branch", value: "b1", display: "Centrum" }] }),
      row({ answers: [{ questionId: "branch", type: "branch", value: "b2", display: "Port" }] }),
      row({ answers: [{ questionId: "branch", type: "branch", value: "bx", display: "Nowa" }] }),
    ];
    const result = run(
      { measure: { kind: "count" }, breakdown: { kind: "branch", key: "city", questionId: "branch", surveyId: "s1" }, filters: {} },
      responses,
    );
    assert.equal(result.items.find((item) => item.label === "Kraków").value, 2);
    assert.equal(result.items.find((item) => item.label === "Gdańsk").value, 1);
    assert.equal(result.items.find((item) => item.label === "(none)").value, 1);
  });

  it("liczy NPS, rozkład i średni czas", () => {
    const responses = [10, 10, 0].map((score, index) => row({
      durationMs: index === 0 ? 60000 : 120000,
      answers: [{ questionId: "nps", type: "nps", value: score }],
    }));
    const nps = run(
      { measure: { kind: "nps", surveyId: "s1", questionId: "nps" }, breakdown: { kind: "none" }, filters: {} },
      responses,
    );
    assert.equal(nps.total, 33);
    assert.equal(nps.nps.promoters, 2);
    assert.equal(nps.nps.detractors, 1);
    assert.equal(nps.nps.passives, 0);
    const duration = run({ measure: { kind: "duration" }, breakdown: { kind: "none" }, filters: {} }, responses);
    assert.equal(duration.total, 100);
  });

  it("średnia sentymentu liczy tylko wspomniane tematy", () => {
    const responses = [
      row({ answers: [{ questionId: "open", analysis: { topics: [
        { id: "t1", name: "Czas", score: 0.5, mentioned: true },
        { id: "t2", name: "Cena", score: -0.5, mentioned: true },
      ] } }] }),
      row({ answers: [{ questionId: "open", analysis: { topics: [
        { id: "t1", name: "Czas", score: 1, mentioned: true },
        { id: "t2", name: "Cena", score: -1, mentioned: false },
      ] } }] }),
    ];
    const result = run(
      { measure: { kind: "sentiment", surveyId: "s1", questionId: "open" }, breakdown: { kind: "topic" }, filters: {} },
      responses,
    );
    assert.equal(result.items.find((item) => item.id === "t1").value, 0.8);
    assert.equal(result.items.find((item) => item.id === "t1").count, 2);
    assert.equal(result.items.find((item) => item.id === "t2").value, -0.5);
    assert.equal(result.items.find((item) => item.id === "t2").count, 1);
  });

  it("układa rozkład pytania na przecięciu atrybutu", () => {
    const responses = [
      row({ attributes: { region: "Północ" }, answers: [{ questionId: "choice", value: "tak" }] }),
      row({ attributes: { region: "Północ" }, answers: [{ questionId: "choice", value: "nie" }] }),
      row({ attributes: { region: "Południe" }, answers: [{ questionId: "choice", value: "tak" }] }),
    ];
    const result = run(
      {
        measure: { kind: "distribution", surveyId: "s1", questionId: "choice" },
        breakdown: { kind: "attribute", key: "region" },
        filters: {},
      },
      responses,
    );
    const north = result.stacked.categories.findIndex((item) => item.label === "Północ");
    const south = result.stacked.categories.findIndex((item) => item.label === "Południe");
    const yes = result.stacked.series.find((item) => item.id === "tak");
    const no = result.stacked.series.find((item) => item.id === "nie");
    assert.equal(yes.values[north], 1);
    assert.equal(no.values[north], 1);
    assert.equal(yes.values[south], 1);
    assert.equal(no.values[south], 0);
  });

  it("filtruje po parametrze ukrytym", () => {
    const responses = [row({ params: { src: "mail" } }), row({ params: { src: "sms" } })];
    const result = run({
      measure: { kind: "count" },
      breakdown: { kind: "none" },
      filters: {
        clauses: [{ source: { type: "param", id: "src" }, operator: "eq", value: "mail" }],
      },
    }, responses);
    assert.equal(result.total, 1);
  });
});

describe("zapis kafelka", () => {
  it("KPI nie dostaje pierścienia, a NPS startuje od własnego widoku", () => {
    const count = { measure: { kind: "count" }, breakdown: { kind: "none" } };
    assert.equal(allowedViz(count).includes("kpi"), true);
    assert.equal(allowedViz(count).includes("donut"), false);
    assert.equal(defaultViz({ measure: { kind: "nps" }, breakdown: { kind: "none" } }), "nps");
    assert.equal(widgetSize("table"), "lg");
    assert.equal(widgetSize("kpi"), "sm");
  });

  it("odrzuca rozkład bez pytania i ustawia domyślny typ", () => {
    const missing = normalizeWidget({ title: "", query: { measure: { kind: "distribution" }, breakdown: { kind: "none" } } }, catalog);
    assert.equal(missing.error, "Choose a question");
    const saved = normalizeWidget({
      id: "11111111-1111-1111-1111-111111111111",
      title: "Odpowiedzi",
      query: { measure: { kind: "count" }, breakdown: { kind: "param", key: "src" }, filters: {} },
    }, catalog);
    assert.equal(saved.widget.viz, "bar");
    assert.equal(saved.widget.size, "md");
    assert.equal(saved.widget.title, "Odpowiedzi");
  });
});
