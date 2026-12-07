import assert from "node:assert/strict";
import test from "node:test";
import {
  appendPick,
  campaignPhase,
  firstAnswerQuestion,
  normalizeFollowups,
  parsePick,
  seedPick,
  suggestEmailColumn,
  themedInvitationHtml,
  warsawInput,
  warsawToUtc,
  withoutPlainSurveyButton,
} from "./campaign.js";
import { followupHtml, isPlainFollowup, themedFollowupHtml } from "./invitationHtml.js";
import { renderInvitation, renderSuppliedInvitation } from "./mailing.js";
import { ensureSurveyLink } from "./mailQuestion.js";

test("godzina z Warszawy zapisuje się jako UTC", () => {
  const summer = warsawToUtc("2026-07-01T15:00");
  assert.equal(summer.toISOString(), "2026-07-01T13:00:00.000Z");
  assert.equal(warsawInput(summer), "2026-07-01T15:00");
  const winter = warsawToUtc("2026-01-15T15:00");
  assert.equal(winter.toISOString(), "2026-01-15T14:00:00.000Z");
  assert.equal(warsawInput(winter), "2026-01-15T15:00");
});

test("nieistniejąca godzina zmiany czasu nie przechodzi", () => {
  assert.equal(warsawToUtc("2026-03-29T02:30"), null);
  assert.equal(warsawToUtc("jutro"), null);
});

test("faza kampanii zależy od uzbrojenia i terminu", () => {
  const future = new Date("2026-08-01T10:00:00.000Z");
  const now = new Date("2026-07-01T10:00:00.000Z");
  assert.equal(campaignPhase({ status: "active" }, { pending: 3 }), "draft");
  assert.equal(campaignPhase({ status: "active", armedAt: now, sendAt: future }, { pending: 3 }, now), "scheduled");
  assert.equal(campaignPhase({ status: "active", armedAt: now, sendAt: null }, { pending: 2, sent: 1 }, now), "sending");
  assert.equal(campaignPhase({ status: "active", armedAt: now }, { sent: 4 }, now), "sent");
  assert.equal(campaignPhase({ status: "closed", armedAt: now }, { sent: 1 }, now), "paused");
});

test("follow-up wymaga tematu, linku i liczby dni", () => {
  const saved = normalizeFollowups([{ delayDays: 3, subject: "Przypomnienie", html: "<p>{{link}}</p>" }]);
  assert.equal(saved[0].delayDays, 3);
  assert.throws(() => normalizeFollowups([{ delayDays: 0, subject: "A", html: "{{link}}" }]), /dni/);
  assert.throws(() => normalizeFollowups([{ delayDays: 2, subject: "A", html: "<p>bez linku</p>" }]), /link/);
});

test("kolumna e-mail jest rozpoznawana po nagłówku", () => {
  assert.equal(suggestEmailColumn(["imie", "E-mail", "miasto"]), 1);
  assert.equal(suggestEmailColumn(["adres", "miasto"]), 0);
});

test("znacznik pierwszego pytania pomija paragraf z tytułem ankiety", () => {
  const survey = {
    title: "Jak Ci się u nas podobało?",
    pages: [{
      questions: [
        { id: "q1", type: "text", title: "Jak Ci się u nas podobało?" },
        {
          id: "q2",
          type: "nps",
          title: "Na ile prawdopodobne jest, że polecisz naszą kawiarnię?",
        },
      ],
    }],
  };
  const question = firstAnswerQuestion(survey);
  assert.equal(question.id, "q2");
  assert.deepEqual(seedPick(survey, parsePick("q2:8")), { q2: 8 });
  assert.deepEqual(seedPick(survey, parsePick("q1:8")), {});
});

test("kliknięcie opcji w mailu zaznacza pierwsze pytanie", () => {
  const survey = {
    pages: [{
      questions: [{
        id: "q1",
        type: "single",
        title: "Ocena",
        options: [{ id: "a", label: "Tak" }, { id: "b", label: "Nie" }],
      }],
    }],
  };
  const link = appendPick("https://app.test/a/abc?r=token", "q1", "a");
  assert.match(link, /pick=q1%3Aa/);
  assert.deepEqual(seedPick(survey, parsePick("q1:a")), { q1: "a" });
  assert.deepEqual(seedPick(survey, parsePick("q1:brak")), {});
});

test("zaproszenie ma link do ankiety, a podgląd pytania go zostawia", () => {
  const source = themedInvitationHtml({});
  assert.match(source, /\{\{pierwsze_pytanie\}\}/);
  assert.match(source, /href="\{\{link\}\}"/);
  assert.match(source, /Fill in the survey/);
  const polish = themedInvitationHtml({}, "pl");
  assert.match(polish, /Wypełnij ankietę/);
  const question = '<p>Pytanie</p><a href="https://example.test/a/x?pick=q2%3A3">3</a>';
  const sent = renderInvitation({
    subject: "Ankieta",
    html: source,
    text: "Ankieta",
    surveyTitle: "Tytuł",
    link: "https://example.test/a/x",
    questionHtml: question,
  });
  assert.match(sent.html, /https:\/\/example\.test\/a\/x/);
  assert.match(sent.html, /Fill in the survey/);
  assert.match(sent.html, /pick=q2%3A3/);
  assert.equal(sent.html.includes("{{pierwsze_pytanie}}"), false);
  const repaired = ensureSurveyLink("<p>{{pierwsze_pytanie}}</p>");
  assert.match(repaired, /href="\{\{link\}\}"/);
  assert.equal(ensureSurveyLink(repaired), repaired);
  assert.equal(withoutPlainSurveyButton('<a href="{{link}}?pick=q2%3A1">1</a>').includes("pick=q2"), true);
});

test("follow-up korzysta z oprawy pierwszej wiadomości", () => {
  const theme = { preset: "custom", primary: "#112233" };
  const invitation = themedInvitationHtml(theme);
  const followup = followupHtml(invitation, theme);
  assert.match(followup, /#112233/i);
  assert.match(followup, /This is a reminder to complete a short survey/);
  assert.match(followup, /href="\{\{link\}\}"/);
  assert.equal(followup.includes("{{pierwsze_pytanie}}"), false);
  assert.equal(followup.includes("Hello, please complete a short survey."), false);
  assert.equal(
    isPlainFollowup(`<p>Reminder about the survey {{ankieta}}.</p><p><a href="{{link}}">Fill in the survey</a></p>`),
    true
  );
  assert.equal(isPlainFollowup(`<p>Przypominamy o ankiecie {{ankieta}}.</p><p><a href="{{link}}">Wypełnij ankietę</a></p>`), true);
  const invitationPl = themedInvitationHtml(theme, "pl");
  const followupPl = followupHtml(invitationPl, theme, "pl");
  assert.match(followupPl, /Przypominamy o wypełnieniu krótkiej ankiety/);
  assert.equal(followupPl.includes("Dzień dobry, prosimy o wypełnienie krótkiej ankiety."), false);
  assert.match(followupHtml("", theme), /#112233/i);
  assert.equal(themedFollowupHtml({}).includes("{{link}}"), true);
});

test("test mailingu używa podanej treści", () => {
  const message = renderSuppliedInvitation({
    subject: "Temat testu",
    html: "<p>Aktualna treść {{ankieta}}</p><p>{{pierwsze_pytanie}}</p>",
    surveyTitle: "Kawiarnia",
    link: "https://example.test/a/x",
    questionHtml: "<p>Pytanie z edytora</p>",
  });
  assert.equal(message.subject, "Temat testu");
  assert.match(message.html, /Aktualna treść Kawiarnia/);
  assert.match(message.html, /Pytanie z edytora/);
  assert.equal(message.html.includes("{{pierwsze_pytanie}}"), false);
});
