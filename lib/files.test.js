import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  blankFileSettings,
  cleanFileAnswer,
  fileAnswerError,
  fileObjectKey,
  formatFiles,
  normalizeFileSettings,
} from "./files.js";
import { isFilled, sourceOperators } from "./rules.js";
import { blankQuestion, normalizePages } from "./shape.js";

const surveyId = "a".repeat(24);

function question(extra = {}) {
  return { type: "file", required: false, settings: blankFileSettings(), ...extra };
}

function stored(name, size = 1200) {
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  return { key: fileObjectKey(surveyId, ext), name, contentType: "application/pdf", size };
}

describe("ustawienia pliku", () => {
  it("zaczyna od wszystkich rozszerzeń, 5 MB i jednego pliku", () => {
    assert.deepEqual(blankFileSettings(), { extensions: [], maxMb: 5, maxFiles: 1 });
    assert.deepEqual(blankQuestion("file").settings, blankFileSettings());
  });

  it("przycina listę, rozmiar i liczbę", () => {
    assert.deepEqual(normalizeFileSettings({ extensions: "PDF, pdf, .docx, źle, tar.gz", maxMb: 99, maxFiles: 0 }), {
      extensions: ["pdf", "docx"],
      maxMb: 25,
      maxFiles: 1,
    });
  });

  it("zostawia ustawienia po normalizacji ankiety", () => {
    const saved = normalizePages([
      { id: "p1", questions: [{ id: "q1", type: "file", title: "CV", settings: { extensions: ["png"], maxMb: 2, maxFiles: 3 } }] },
    ]);
    assert.equal(saved.ok, true);
    assert.deepEqual(saved.pages[0].questions[0].settings, { extensions: ["png"], maxMb: 2, maxFiles: 3 });
  });
});

describe("odpowiedź z plikiem", () => {
  it("wymaga pliku tylko gdy pytanie jest wymagane", () => {
    assert.equal(fileAnswerError(question({ required: true }), []), "required");
    assert.equal(fileAnswerError(question(), null), null);
  });

  it("przyjmuje klucz tej ankiety i odrzuca obcą ankietę oraz podgląd przy zapisie", () => {
    const file = stored("cv.pdf");
    const ask = question({ required: true });
    assert.equal(fileAnswerError(ask, [file]), null);
    assert.deepEqual(cleanFileAnswer(surveyId, ask, [file]), [file]);
    assert.equal(cleanFileAnswer("b".repeat(24), ask, [file]), null);
    const preview = [{ preview: true, name: "cv.pdf", size: 20 }];
    assert.equal(fileAnswerError(ask, preview), null);
    assert.equal(cleanFileAnswer(surveyId, ask, preview), null);
    assert.equal(isFilled(ask, preview), true);
  });

  it("pilnuje rozszerzenia, rozmiaru i liczby", () => {
    const limited = question({ settings: { extensions: ["pdf"], maxMb: 1, maxFiles: 1 } });
    assert.equal(fileAnswerError(limited, [stored("notatka.txt", 10)]), "file_type");
    assert.equal(fileAnswerError(limited, [stored("cv.pdf", 2 * 1024 * 1024)]), "file_size");
    assert.equal(fileAnswerError(limited, [stored("a.pdf", 10), stored("b.pdf", 10)]), "file_count");
    assert.equal(formatFiles([stored("a.pdf"), stored("b.pdf")]), "a.pdf, b.pdf");
  });

  it("w logice ma tylko udzielono i nie udzielono", () => {
    assert.deepEqual(
      sourceOperators("file").map((item) => item.id),
      ["answered", "not_answered"]
    );
  });
});
