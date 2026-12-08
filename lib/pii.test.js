import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aiValue, anonymizeAnswer, anonymizedOnly, modelView, stripsPii } from "./pii.js";
import { compactSummary, summarize } from "./summary.js";

process.env.PRESIDIO_URL = "http://presidio.test";

function fakeFetch(calls = []) {
  return async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    return { ok: true, json: async () => ({ text: body.text.replace(/Jan Kowalski|Anna/g, "<PERSON>") }) };
  };
}

const failing = async () => ({ ok: false, status: 503, json: async () => ({}) });

const open = { id: "q", type: "long_text", title: "Opinia", settings: { stripPii: true } };
const probe = { id: "p", type: "probe", title: "Dlaczego", settings: { stripPii: true } };

describe("dane osobowe w odpowiedziach otwartych", () => {
  it("flaga działa tylko dla pytań otwartych", () => {
    assert.equal(stripsPii(open), true);
    assert.equal(stripsPii({ type: "email", settings: { stripPii: true } }), false);
    assert.equal(stripsPii({ type: "short_text", settings: {} }), false);
  });

  it("zostawia oryginał i dopisuje wersję zanonimizowaną", async () => {
    const calls = [];
    const answer = { questionId: "q", value: "Obsługiwał mnie Jan Kowalski", display: "Obsługiwał mnie Jan Kowalski" };
    await anonymizeAnswer(open, answer, "pl", { fetcher: fakeFetch(calls) });
    assert.equal(answer.value, "Obsługiwał mnie Jan Kowalski");
    assert.equal(answer.anonymized, "Obsługiwał mnie <PERSON>");
    assert.equal(answer.piiStatus, "ready");
    assert.equal(calls[0].url, "http://presidio.test/anonymize");
    assert.equal(calls[0].body.language, "pl");
  });

  it("anonimizuje tury i podsumowanie dopytania", async () => {
    const answer = {
      questionId: "p",
      value: { turns: [{ role: "respondent", text: "Anna była miła" }, { role: "agent", text: "Co dokładnie?" }], summary: "Chwali Anna", done: true },
    };
    await anonymizeAnswer(probe, answer, "en", { fetcher: fakeFetch() });
    assert.equal(answer.value.turns[0].text, "Anna była miła");
    assert.deepEqual(answer.anonymized.turns.map((turn) => turn.text), ["<PERSON> była miła", "Co dokładnie?"]);
    assert.equal(answer.anonymized.summary, "Chwali <PERSON>");
  });

  it("gdy usługa nie działa, AI nie dostaje oryginału", async () => {
    const answer = { questionId: "q", value: "Jan Kowalski" };
    await anonymizeAnswer(open, answer, "pl", { fetcher: failing });
    assert.equal(answer.piiStatus, "pending");
    assert.equal(aiValue(open, answer), null);
    await anonymizeAnswer(open, answer, "pl", { fetcher: failing });
    assert.equal(answer.piiStatus, "failed");
    assert.equal(answer.value, "Jan Kowalski");
    assert.equal(anonymizedOnly(open, answer).value, null);
  });

  it("stara odpowiedź bez wersji zanonimizowanej nie trafia do AI po włączeniu flagi", () => {
    assert.equal(aiValue(open, { questionId: "q", value: "Jan Kowalski" }), null);
    assert.equal(aiValue({ ...open, settings: {} }, { questionId: "q", value: "Jan Kowalski" }), "Jan Kowalski");
  });

  it("podsumowanie dla AI bierze próbki bez danych osobowych, panel widzi oryginał", () => {
    const survey = { pages: [{ id: "p1", questions: [open, probe] }] };
    const responses = [
      {
        answers: [
          { questionId: "q", value: "Jan Kowalski pomógł", anonymized: "<PERSON> pomógł", piiStatus: "ready" },
          { questionId: "p", value: { turns: [{ role: "respondent", text: "Anna" }], summary: "" }, anonymized: { turns: [{ role: "respondent", text: "<PERSON>" }], summary: "" }, piiStatus: "ready" },
        ],
      },
      { answers: [{ questionId: "q", value: "Anna dzwoniła", anonymized: null, piiStatus: "failed" }] },
    ];
    const summary = summarize(survey, responses);
    assert.deepEqual(summary[0].texts, ["Jan Kowalski pomógł", "Anna dzwoniła"]);
    const compact = compactSummary("Badanie", summary, 2);
    assert.deepEqual(compact.questions[0].samples, ["<PERSON> pomógł"]);
    assert.deepEqual(compact.questions[1].samples, ["<PERSON>"]);
  });

  it("widok dla modelu zastępuje treść wersją zanonimizowaną", () => {
    const survey = { title: "Badanie", pages: [{ id: "p1", questions: [open] }] };
    const view = modelView(survey, [{ answers: [{ questionId: "q", value: "Jan Kowalski", display: "Jan Kowalski", anonymized: "<PERSON>", piiStatus: "ready" }] }]);
    assert.equal(view.survey.pages[0].questions[0].settings.stripPii, undefined);
    assert.equal(view.rows[0].answers[0].value, "<PERSON>");
    assert.equal(view.rows[0].answers[0].display, "");
    assert.equal(JSON.stringify(view).includes("Kowalski"), false);
    assert.equal(survey.pages[0].questions[0].settings.stripPii, true);
  });
});
