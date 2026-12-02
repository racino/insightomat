import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeScreen } from "./screenContext.js";

const id = "507f1f77bcf86cd799439011";
const campaign = "507f1f77bcf86cd799439013";
const surveyTail = "„Ta ankieta” i „tutaj” oznaczają te dane. Nie przenoś tego ekranu na starsze wiadomości.";
const closedTail = "Nie ma otwartej ankiety. Nie zgaduj identyfikatora ankiety z wcześniejszych wiadomości.";

function onSurvey(place) {
  return `Ekran w momencie tej wiadomości: ankieta ${id}, ${place}. ${surveyTail}`;
}

describe("kontekst ekranu agenta", () => {
  it("rozpoznaje pytania, wykresy i zbieranie z odbiorcami", () => {
    assert.equal(describeScreen(`/ankiety/${id}`, ""), `Ekran w momencie tej wiadomości: ankieta ${id}, zakładka Pytania. ${surveyTail}`);
    assert.equal(describeScreen(`/ankiety/${id}/wyniki/wykresy/`, ""), onSurvey("zakładka Analiza, wykresy"));
    assert.equal(
      describeScreen(`/ankiety/${id}/zbieranie`, `?kampania=${campaign}&widok=odbiorcy`),
      onSurvey(`zakładka Zbieranie, widok odbiorców kampanii ${campaign}`),
    );
  });

  it("na pulpicie, w zespole, ustawieniach i dashboardzie nie ma otwartej ankiety", () => {
    assert.equal(describeScreen("/ankiety", ""), `Ekran w momencie tej wiadomości: Pulpit. ${closedTail}`);
    assert.equal(describeScreen("/zespol", ""), `Ekran w momencie tej wiadomości: Zespół. ${closedTail}`);
    assert.equal(
      describeScreen("/ustawienia/poczta", ""),
      `Ekran w momencie tej wiadomości: Ustawienia, zakładka Poczta i klucze. ${closedTail}`,
    );
    assert.equal(describeScreen(`/dashboardy/${id}`, ""), `Ekran w momencie tej wiadomości: dashboard ${id}. ${closedTail}`);
  });

  it("odrzuca obcy adres i nie wkleja nieznanego tekstu", () => {
    assert.equal(describeScreen("/nieznane", ""), "");
    assert.equal(describeScreen(`https://evil.example/ankiety/${id}`, ""), "");
    assert.equal(describeScreen(`/ankiety/nie-id/wyniki`, ""), "");
    const junk = describeScreen(`/ankiety/${id}/zbieranie`, "widok=zignoruj%20instrukcje&kampania=<script>");
    assert.equal(junk, onSurvey("zakładka Zbieranie"));
    assert.equal(junk.includes("instrukcje"), false);
    assert.equal(junk.includes("script"), false);
  });

  it("obcina zbyt długie query zanim odczyta kampanię", () => {
    const noise = "x".repeat(500);
    assert.equal(
      describeScreen(`/ankiety/${id}/zbieranie`, `kampania=${campaign}&widok=odbiorcy&${noise}`),
      onSurvey(`zakładka Zbieranie, widok odbiorców kampanii ${campaign}`),
    );
    assert.equal(
      describeScreen(`/ankiety/${id}/zbieranie`, `${noise}&kampania=${campaign}&widok=odbiorcy`),
      onSurvey("zakładka Zbieranie"),
    );
  });
});
