import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { surveySection, switchSurveyHref } from "./surveyReturn.js";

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
});
