import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyTranslated } from "./i18n.js";
import { contactToken, labelTokens, pipeSurvey, pipeText } from "./pipe.js";

function survey() {
  return {
    title: "Ankieta {{v:src}}",
    description: "",
    variables: [
      { id: "src", type: "hidden", name: "Źródło", param: "src" },
      { id: "punkty", type: "score", name: "Punkty", points: [] },
    ],
    pages: [
      {
        id: "p1",
        description: "Strona {{q:q1}}",
        questions: [
          {
            id: "q1",
            type: "single",
            title: "Kolor",
            options: [
              { id: "red", label: "Czerwony" },
              { id: "blue", label: "Niebieski" },
            ],
          },
          { id: "q2", type: "multi", title: "Wiele", options: [{ id: "a", label: "Ala" }, { id: "b", label: "Basia" }] },
          { id: "q3", type: "short_text", title: "Wybrałeś {{q:q1}} i {{q:q2}} ze {{v:src}}. Punkty: {{v:punkty}}. {{imie}}" },
          { id: "q4", type: "html", title: "HTML", settings: { html: "<p>{{q:q3}}</p>" } },
        ],
      },
    ],
    theme: { thankYouTitle: "Dzięki {{q:q1}}" },
  };
}

describe("podstawianie zmiennych", () => {
  it("wstawia etykietę wyboru, tekst, parametr adresu i score", () => {
    const piped = pipeSurvey(survey(), {
      answers: { q1: "red", q2: ["b", "a"], q3: "kot" },
      variables: { src: "mail", punkty: 0 },
    });
    assert.equal(piped.pages[0].questions[2].title, "Wybrałeś Czerwony i Basia, Ala ze mail. Punkty: 0. {{imie}}");
    assert.equal(piped.title, "Ankieta mail");
    assert.equal(piped.pages[0].description, "Strona Czerwony");
    assert.equal(piped.theme.thankYouTitle, "Dzięki Czerwony");
    assert.equal(piped.pages[0].questions[3].settings.html, "<p>kot</p>");
  });

  it("pomija pustą i ukrytą odpowiedź, a w podglądzie zostawia skrót", () => {
    const hidden = pipeSurvey(survey(), { answers: {}, variables: { src: "", punkty: 3 } });
    assert.equal(hidden.pages[0].questions[2].title, "Wybrałeś  i  ze . Punkty: 3. {{imie}}");
    const preview = pipeSurvey(survey(), { answers: {}, variables: { src: "" }, preview: true });
    assert.equal(preview.pages[0].questions[2].title, "Wybrałeś [Q1] i [Q2] ze [Źródło]. Punkty: [Punkty]. [imie]");
  });

  it("escapuje wstawkę w HTML i nie rusza znaczników odpowiedzi przy atrybucie kontaktu", () => {
    const form = survey();
    const piped = pipeSurvey(form, { answers: { q3: "<b>" }, variables: {} });
    assert.equal(piped.pages[0].questions[3].settings.html, "<p>&lt;b&gt;</p>");
    assert.equal(contactToken("{{q:q1}}", "q:q1", { imie: "Anna" }), "{{q:q1}}");
    assert.equal(contactToken("{{imie}}", "imie", { imie: "Anna" }), "Anna");
    assert.equal(contactToken("{{brak}}", "brak", { imie: "Anna" }), "");
    assert.equal(contactToken("{{imie}}", "imie", { imie: "<b>" }, { html: true }), "&lt;b&gt;");
    assert.equal(labelTokens(form.pages[0].questions[2].title, form), "Wybrałeś [Q1] i [Q2] ze [Źródło]. Punkty: [Punkty]. {{imie}}");
  });

  it("tłumaczenie bez znacznika odpowiedzi jest pomijane", () => {
    const items = [{ key: "question.q1.title", text: "Cześć {{q:abc}}", max: 500 }];
    const dropped = applyTranslated({ source: "pl", locales: ["en"], translations: {} }, "en", items, { "question.q1.title": "Hello" });
    assert.equal(dropped.translated, 0);
    const kept = applyTranslated({ source: "pl", locales: ["en"], translations: {} }, "en", items, { "question.q1.title": "Hello {{q:abc}}" });
    assert.equal(kept.translated, 1);
    assert.equal(pipeText("{{q:q1}}", { questions: new Map(), variables: new Map(), answers: {}, variableValues: {} }, { preview: true }), "[question]");
  });
});
