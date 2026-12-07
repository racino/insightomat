import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { accountNotice, chatConfigured, contactNotice, limitUnlockNotice, postChat, surveyNotice } from "./notify.js";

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
    assert.match(text, /^New account/);
    assert.match(text, /Name: Anna Nowak/);
    assert.match(text, /Email: anna@firma.pl/);
    assert.match(text, /Team: Firma/);
    assert.match(text, /Source: registration/);
  });

  it("oznacza konto z zaproszenia", () => {
    const text = accountNotice({ name: "Jan", email: "jan@firma.pl", teamName: "Zespół", invited: true });
    assert.match(text, /Source: team invitation/);
  });

  it("opisuje nową ankietę z linkiem", () => {
    process.env.APP_URL = "https://insightomat.com";
    const text = surveyNotice({
      title: "Satysfakcja",
      surveyId: "abc123",
      userName: "Anna Nowak",
      userEmail: "anna@firma.pl",
      teamName: "Firma",
      source: "from a description",
    });
    assert.match(text, /^New survey/);
    assert.match(text, /Title: Satysfakcja/);
    assert.match(text, /Author: Anna Nowak · anna@firma.pl/);
    assert.match(text, /Source: from a description/);
    assert.match(text, /Link: https:\/\/insightomat\.com\/surveys\/abc123/);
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
    assert.match(text, /^Limit unlock request/);
    assert.match(text, /Limit: tokens/);
    assert.match(text, /Name: Anna Nowak/);
    assert.match(text, /Email: anna@firma.pl/);
    assert.match(text, /Team: Firma/);
    assert.match(text, /Emails: 10 \/ 10/);
    assert.match(text, /Tokens: 100 015 \/ 100 000/);
  });

  it("opisuje wiadomość z formularza kontaktowego", () => {
    const text = contactNotice({
      name: "Anna Nowak",
      email: "anna@firma.pl",
      company: "Firma",
      topic: "Self-hosted",
      message: "Pierwsza linia\r\n\n\n\nDruga linia",
      page: "/deployment",
    });
    assert.match(text, /^Contact form/);
    assert.match(text, /Name: Anna Nowak/);
    assert.match(text, /Email: anna@firma.pl/);
    assert.match(text, /Company: Firma/);
    assert.match(text, /Topic: Self-hosted/);
    assert.match(text, /Page: \/deployment/);
    assert.match(text, /Message:\nPierwsza linia\n\nDruga linia$/);
  });

  it("pomija puste pola formularza kontaktowego", () => {
    const text = contactNotice({ name: "Anna", email: "anna@firma.pl", topic: "Cloud", message: "Dzień dobry" });
    assert.doesNotMatch(text, /Company:/);
    assert.doesNotMatch(text, /Page:/);
  });

  it("wie, czy webhook jest ustawiony", () => {
    delete process.env[ENV];
    assert.equal(chatConfigured(), false);
    process.env[ENV] = "https://example.com/hook";
    assert.equal(chatConfigured(), false);
    process.env[ENV] = "https://chat.googleapis.com/v1/spaces/x/messages?key=k&token=t";
    assert.equal(chatConfigured(), true);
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
      assert.equal(await postChat("New account"), false);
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
      assert.equal(await postChat("New account"), false);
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
      assert.equal(await postChat("New survey\nTitle: Test"), true);
      assert.equal(seen.url, process.env[ENV]);
      assert.equal(seen.options.method, "POST");
      assert.deepEqual(JSON.parse(seen.options.body), { text: "New survey\nTitle: Test" });
    } finally {
      global.fetch = original;
    }
  });
});