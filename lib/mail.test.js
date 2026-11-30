import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BRAND_NAME } from "./config.js";
import { mailHtml } from "./mail.js";
import { legacyTemplateHtml, sanitizeMailHtml } from "./mailing.js";

describe("mailHtml", () => {
  it("składa kartę ze znakiem marki", () => {
    const html = mailHtml({
      title: "Zaproszenie do zespołu",
      paragraphs: ["Dzień dobry."],
      link: "https://ankieta.example/zaproszenie",
      linkLabel: "Przyjmij zaproszenie",
    });
    assert.match(html, />I<\/td>/);
    assert.match(html, new RegExp(BRAND_NAME));
    assert.match(html, /Wiadomość z Insightomat/);
    assert.match(html, /#f3f6f7/);
    assert.match(html, /#ffffff/);
    assert.match(html, /#e3e9ed/);
    assert.match(html, /#14212b/);
    assert.match(html, /#5c6d7a/);
    assert.match(html, /#5d16cd/);
    assert.match(html, /border-radius:8px/);
    assert.match(html, /href="https:\/\/ankieta\.example\/zaproszenie"/);
    assert.match(html, />Przyjmij zaproszenie</);
    assert.match(html, />Zaproszenie do zespołu</);
    assert.match(html, />Dzień dobry\.</);
  });

  it("escapuje treść i pomija akapit będący samym linkiem", () => {
    const link = "https://ankieta.example/a?x=1&y=2";
    const html = mailHtml({
      title: `<b>Ankieta</b>`,
      paragraphs: ["Prosimy o wypełnienie.", link, "{{link}}", "  {{link}}  "],
      link,
      linkLabel: `Wypełnij "ankietę"`,
    });
    assert.match(html, /&lt;b&gt;Ankieta&lt;\/b&gt;/);
    assert.doesNotMatch(html, /<b>Ankieta<\/b>/);
    assert.match(html, />Prosimy o wypełnienie\.</);
    assert.match(html, /href="https:\/\/ankieta\.example\/a\?x=1&amp;y=2"/);
    assert.match(html, /Wypełnij &quot;ankietę&quot;/);
    assert.equal(html.includes(`>${link}<`), false);
    assert.equal(html.includes(">{{link}}<"), false);
  });

  it("zostawia {{link}} i {{ankieta}} po oczyszczeniu HTML", () => {
    const html = sanitizeMailHtml(legacyTemplateHtml());
    assert.match(html, /href="\{\{link\}\}"/);
    assert.match(html, /\{\{ankieta\}\}/);
    assert.match(html, /#5d16cd/);
    assert.match(html, /#f3f6f7/);
    assert.match(html, />Wypełnij ankietę</);
    assert.equal(html.includes(">{{link}}<"), false);
    assert.match(html, />Dziękujemy\.</);
  });
});
