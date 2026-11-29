import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractBriefText, MAX_BRIEF_BYTES, MAX_BRIEF_CHARS, surveyBriefMessage } from "./brief.js";

function base64(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value);
  return buffer.toString("base64");
}

describe("materiał do ankiety", () => {
  it("czyta tekst i csv", async () => {
    const text = await extractBriefText({
      filename: "notatki.txt",
      contentBase64: base64("Ankieta satysfakcji po wizycie w kawiarni"),
    });
    assert.equal(text, "Ankieta satysfakcji po wizycie w kawiarni");
    const csv = await extractBriefText({
      filename: "pytania.csv",
      contentBase64: base64("temat;pytanie\nkawa;Jak smakowała?"),
    });
    assert.match(csv, /Jak smakowała/);
  });

  it("czyta arkusz", async () => {
    const loaded = await import("xlsx");
    const XLSX = loaded.read ? loaded : loaded.default;
    const sheet = XLSX.utils.aoa_to_sheet([
      ["temat", "pytanie"],
      ["kawa", "Jak smakowała?"],
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Brief");
    const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" });
    const text = await extractBriefText({ filename: "brief.xlsx", contentBase64: base64(buffer) });
    assert.match(text, /Jak smakowała/);
  });

  it("odrzuca złe rozszerzenie, pusty tekst i za duży plik", async () => {
    await assert.rejects(
      () => extractBriefText({ filename: "ankieta.json", contentBase64: base64('{"title":"x"}') }),
      /Dozwolone pliki/
    );
    await assert.rejects(
      () => extractBriefText({ filename: "pusto.txt", contentBase64: base64("krótko") }),
      /nie udało się odczytać tekstu/
    );
    await assert.rejects(
      () => extractBriefText({ filename: "duzy.txt", contentBase64: base64("a".repeat(MAX_BRIEF_BYTES + 1)) }),
      /za duży/
    );
    await assert.rejects(
      () => extractBriefText({ filename: "notatki.docx", contentBase64: base64("to nie jest dokument") }),
      /Nie udało się odczytać pliku/
    );
  });

  it("układa polecenie z opisu, z pliku albo z obu", () => {
    assert.equal(surveyBriefMessage({ prompt: "Krótka ankieta satysfakcji po zakupie" }), "Krótka ankieta satysfakcji po zakupie");
    assert.match(surveyBriefMessage({ material: "Notatki z wywiadów z gośćmi kawiarni" }), /^Ułóż ankietę na podstawie załączonego materiału\./);
    const both = surveyBriefMessage({ prompt: "Pięć pytań", material: "Goście oceniają kawę i obsługę w lokalu" });
    assert.match(both, /Polecenie:\nPięć pytań/);
    assert.match(both, /Materiał:\nGoście oceniają/);
    assert.throws(() => surveyBriefMessage({ prompt: "za krótko" }), /Opisz badanie/);
    assert.throws(() => surveyBriefMessage({ prompt: "a".repeat(4001) }), /Opis jest za długi/);
    const long = surveyBriefMessage({ material: "x".repeat(MAX_BRIEF_CHARS + 50) });
    assert.equal(long.length, "Ułóż ankietę na podstawie załączonego materiału.\n\nMateriał:\n".length + MAX_BRIEF_CHARS);
  });
});
