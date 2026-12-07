import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { surveySection, switchSurveyHref } from "./surveyReturn.js";

const id = "507f1f77bcf86cd799439011";
const other = "507f1f77bcf86cd799439012";

describe("survey return paths", () => {
  it("rozpoznaje ekran ankiety i obcina ukośnik na końcu", () => {
    assert.equal(surveySection(`/surveys/${id}`, id), "");
    assert.equal(surveySection(`/surveys/${id}/results/charts`, id), "/results/charts");
    assert.equal(surveySection(`/surveys/${id}/results/`, id), "/results");
    assert.equal(surveySection("/surveys", id), null);
    assert.equal(surveySection(`/surveys/${other}/results`, id), null);
  });

  it("zostawia ten sam ekran i zrzuca query przy zmianie ankiety", () => {
    assert.equal(switchSurveyHref(`/surveys/${id}/results/charts`, id, other), `/surveys/${other}/results/charts`);
    assert.equal(switchSurveyHref(`/surveys/${id}`, id, other), `/surveys/${other}`);
    assert.equal(switchSurveyHref(`/settings`, id, other), `/surveys/${other}`);
  });
});
