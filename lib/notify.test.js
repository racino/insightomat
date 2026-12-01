import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { accountNotice, limitUnlockNotice, postChat, surveyNotice } from "./notify.js";

const ENV = "GOOGLE_CHAT_WEBHOOK_URL";

describe("powiadomienia Google Chat", () => {
  const previousWebhook = process.env[ENV];
  const previousApp = process.env.APP_URL;

  afterEach(() => {
    if (previousWebhook == null) delete process.env[ENV];
    else process.env[ENV] = previousWebhook;
    if (previousApp == null) delete process.env.APP_URL;
    else process.env.APP_URL = previousApp;
  });

  it("opisuje nowe konto", () => {
    const text = accountNotice({
      name: "Anna Nowak",
      email: "anna@firma.pl",
      teamName: "Firma",
      invited: false,
    });
    assert.match(text, /^Nowe konto/);
    assert.match(text, /Imię: Anna Nowak/);
    assert.match(text, /E-mail: anna@firma.pl/);
    assert.match(text, /Zespół: Firma/);
    assert.match(text, /Źródło: rejestracja/);
  });

  it("oznacza konto z zaproszenia", () => {
    const text = accountNotice({ name: "Jan", email: "jan@firma.pl", teamName: "Zespół", invited: true });
    assert.match(text, /Źródło: zaproszenie do zespołu/);
  });

  it("opisuje nową ankietę z linkiem", () => {
    process.env.APP_URL = "https://insightomat.com";
    const text = surveyNotice({
      title: "Satysfakcja",
      surveyId: "abc123",
      userName: "Anna Nowak",
      userEmail: "anna@firma.pl",
      teamName: "Firma",
      source: "z opisu",
    });
    assert.match(text, /^Nowa ankieta/);
    assert.match(text, /Tytuł: Satysfakcja/);
    assert.match(text, /Autor: Anna Nowak · anna@firma.pl/);
    assert.match(text, /Źródło: z opisu/);
    assert.match(text, /Link: https:\/\/insightomat\.com\/ankiety\/abc123/);
  });

  it("opisuje prośbę o odblokowanie limitu", () => {
    const text = limitUnlockNotice({
      kind: "tokens",
      name: "Anna Nowak",
      email: "anna@firma.pl",
      teamName: "Firma",
      emailsUsed: 10,
      emailLimit: 10,
      tokensUsed: 100015,
      tokenLimit: 100000,
    });
    assert.match(text, /^Prośba o odblokowanie limitu/);
    assert.match(text, /Limit: tokeny/);
    assert.match(text, /Imię: Anna Nowak/);
    assert.match(text, /E-mail: anna@firma.pl/);
    assert.match(text, /Zespół: Firma/);
    assert.match(text, /E-maile: 10 \/ 10/);
    assert.match(text, /Tokeny: 100 015 \/ 100 000/);
  });

  it("nie wysyła nic bez adresu webhooka", async () => {
    delete process.env[ENV];
    let called = false;
    const original = global.fetch;
    global.fetch = async () => {
      called = true;
      return { ok: true };
    };
    try {
      assert.equal(await postChat("Nowe konto"), false);
      assert.equal(called, false);
    } finally {
      global.fetch = original;
    }
  });

  it("odrzuca adres spoza Google Chat", async () => {
    process.env[ENV] = "https://example.com/hook";
    let called = false;
    const original = global.fetch;
    global.fetch = async () => {
      called = true;
      return { ok: true };
    };
    try {
      assert.equal(await postChat("Nowe konto"), false);
      assert.equal(called, false);
    } finally {
      global.fetch = original;
    }
  });

  it("wysyła tekst na webhook", async () => {
    process.env[ENV] = "https://chat.googleapis.com/v1/spaces/TEST/messages?key=k&token=t";
    let seen = null;
    const original = global.fetch;
    global.fetch = async (url, options) => {
      seen = { url, options };
      return { ok: true };
    };
    try {
      assert.equal(await postChat("Nowa ankieta\nTytuł: Test"), true);
      assert.equal(seen.url, process.env[ENV]);
      assert.equal(seen.options.method, "POST");
      assert.deepEqual(JSON.parse(seen.options.body), { text: "Nowa ankieta\nTytuł: Test" });
    } finally {
      global.fetch = original;
    }
  });
});
