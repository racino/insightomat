import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { storedSurveyHref, surveyLocation, surveySection, switchSurveyHref } from "./surveyReturn.js";

const id = "507f1f77bcf86cd799439011";
const other = "507f1f77bcf86cd799439012";

describe("survey return paths", () => {
  it("rozpoznaje ekran ankiety i obcina ukośnik na końcu", () => {
    assert.equal(surveySection(`/ankiety/${id}`, id), "");
    assert.equal(surveySection(`/ankiety/${id}/wyniki/wykresy`, id), "/wyniki/wykresy");
    assert.equal(surveySection(`/ankiety/${id}/wyniki/`, id), "/wyniki");
    assert.equal(surveySection("/ankiety", id), null);
    assert.equal(surveySection(`/ankiety/${other}/wyniki`, id), null);
  });

  it("zostawia ten sam ekran i zrzuca query przy zmianie ankiety", () => {
    assert.equal(switchSurveyHref(`/ankiety/${id}/wyniki/wykresy`, id, other), `/ankiety/${other}/wyniki/wykresy`);
    assert.equal(switchSurveyHref(`/ankiety/${id}`, id, other), `/ankiety/${other}`);
    assert.equal(switchSurveyHref(`/ustawienia`, id, other), `/ankiety/${other}`);
  });

  it("zapisuje pełny adres z filtrem", () => {
    assert.equal(
      surveyLocation(id, `/ankiety/${id}/wyniki`, "collector=abc&from=2026-01-01&page=2"),
      `/ankiety/${id}/wyniki?collector=abc&from=2026-01-01&page=2`,
    );
    const clauses = new URLSearchParams();
    clauses.set("clauses", JSON.stringify([{ source: { type: "question", id: "q1" }, operator: "contains", value: "łódź" }]));
    assert.equal(
      surveyLocation(id, `/ankiety/${id}/wyniki`, clauses.toString()),
      `/ankiety/${id}/wyniki?${clauses.toString()}`,
    );
    assert.equal(surveyLocation(id, `/ankiety/${id}/wyniki`, "clauses={"), `/ankiety/${id}/wyniki`);
    assert.equal(surveyLocation(id, "/ustawienia", ""), "");
  });

  it("odrzuca adres spoza ankiety", () => {
    assert.equal(storedSurveyHref("/ankiety"), "");
    assert.equal(storedSurveyHref("https://evil.example/ankiety/abc"), "");
    assert.equal(storedSurveyHref("//evil.example/ankiety/abc"), "");
    assert.equal(storedSurveyHref(`/ankiety/${id}/../ustawienia`), "");
    assert.equal(storedSurveyHref(`/ankiety/${id}/wyniki?ok=1`), `/ankiety/${id}/wyniki?ok=1`);
  });
});
