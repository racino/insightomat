import { parseCsvTable } from "@/lib/csv";
import { defaultTheme } from "@/lib/theme";
import { clampText } from "@/lib/text";

export const LANGUAGES = [
  { code: "pl", name: "Polski", english: "Polish" },
  { code: "en", name: "English", english: "English" },
  { code: "de", name: "Deutsch", english: "German" },
  { code: "uk", name: "Українська", english: "Ukrainian" },
  { code: "fr", name: "Français", english: "French" },
  { code: "es", name: "Español", english: "Spanish" },
  { code: "it", name: "Italiano", english: "Italian" },
  { code: "cs", name: "Čeština", english: "Czech" },
  { code: "sk", name: "Slovenčina", english: "Slovak" },
  { code: "nl", name: "Nederlands", english: "Dutch" },
  { code: "pt", name: "Português", english: "Portuguese" },
  { code: "sv", name: "Svenska", english: "Swedish" },
  { code: "no", name: "Norsk", english: "Norwegian" },
  { code: "da", name: "Dansk", english: "Danish" },
  { code: "fi", name: "Suomi", english: "Finnish" },
  { code: "ro", name: "Română", english: "Romanian" },
  { code: "hu", name: "Magyar", english: "Hungarian" },
  { code: "ru", name: "Русский", english: "Russian" },
  { code: "zh", name: "中文", english: "Chinese" },
  { code: "ja", name: "日本語", english: "Japanese" },
];

const LANGUAGE_MAP = new Map(LANGUAGES.map((item) => [item.code, item]));
const KEY_RE =
  /^(survey\.(title|description)|page\.[A-Za-z0-9_-]{1,80}\.(title|description)|question\.[A-Za-z0-9_-]{1,80}\.(title|description)|option\.[A-Za-z0-9_-]{1,80}\.label|theme\.(buttonText|thankYouTitle|thankYouText|screenOutTitle|screenOutText)|chrome\.[a-z0-9_]{1,40})$/;
const PLACEHOLDERS = ["page", "total", "min", "max", "current"];
const MAX_LOCALES = 12;

const CHROME = [
  { key: "chrome.back", context: "Back button", text: { en: "Back", pl: "Wstecz" }, max: 40 },
  { key: "chrome.submit", context: "Submit button", text: { en: "Submit", pl: "Wyślij" }, max: 40 },
  { key: "chrome.sending", context: "Button while sending", text: { en: "Sending…", pl: "Wysyłanie…" }, max: 40 },
  { key: "chrome.finish", context: "Finish preview button", text: { en: "Finish", pl: "Zakończ" }, max: 40 },
  { key: "chrome.page", context: "Page number", text: { en: "Page {page} of {total}", pl: "Strona {page} z {total}" }, max: 80 },
  { key: "chrome.preview", context: "Preview bar", text: { en: "Preview — answers are not saved", pl: "Podgląd — odpowiedzi nie są zapisywane" }, max: 120 },
  { key: "chrome.empty", context: "Survey without questions", text: { en: "This survey has no questions yet.", pl: "Ta ankieta nie ma jeszcze pytań." }, max: 160 },
  { key: "chrome.loop", context: "Preview loop error", text: { en: "A rule loops. Change the logic or the answer.", pl: "Reguła tworzy pętlę. Zmień logikę albo odpowiedź." }, max: 180 },
  { key: "chrome.again", context: "Fill again button", text: { en: "Fill in again", pl: "Wypełnij ponownie" }, max: 60 },
  { key: "chrome.choose", context: "Empty list item", text: { en: "Choose", pl: "Wybierz" }, max: 40 },
  { key: "chrome.branch_search", context: "Branch picker — search field", text: { en: "Search for a branch", pl: "Szukaj oddziału" }, max: 60 },
  { key: "chrome.branch_empty", context: "Branch picker — empty directory", text: { en: "No branches to choose from", pl: "Brak oddziałów do wyboru" }, max: 80 },
  { key: "chrome.branch_none", context: "Branch picker — no search results", text: { en: "No branch found", pl: "Nie znaleziono oddziału" }, max: 80 },
  { key: "chrome.branch_geo", context: "Branch picker — geolocation", text: { en: "Use my location", pl: "Użyj mojej lokalizacji" }, max: 60 },
  { key: "chrome.branch_geo_wait", context: "Branch picker — waiting for location", text: { en: "Finding your location…", pl: "Ustalam położenie…" }, max: 60 },
  { key: "chrome.branch_geo_denied", context: "Branch picker — location unavailable", text: { en: "Could not read your location", pl: "Nie udało się odczytać lokalizacji" }, max: 80 },
  { key: "chrome.branch_clear", context: "Branch picker — clear", text: { en: "Clear", pl: "Wyczyść" }, max: 40 },
  { key: "chrome.branch_stale", context: "Branch picker — not on the list", text: { en: "This branch is no longer on the list", pl: "Ten oddział nie jest już na liście" }, max: 80 },
  { key: "chrome.required", context: "Required question", text: { en: "This question is required", pl: "To pytanie jest wymagane" }, max: 120 },
  { key: "chrome.email", context: "Email error", text: { en: "Enter a valid email address", pl: "Podaj poprawny adres e-mail" }, max: 120 },
  { key: "chrome.number", context: "Number error", text: { en: "Enter a number", pl: "Podaj liczbę" }, max: 80 },
  { key: "chrome.min", context: "Number too small", text: { en: "The minimum is {min}", pl: "Minimalna wartość to {min}" }, max: 80 },
  { key: "chrome.max", context: "Number too large", text: { en: "The maximum is {max}", pl: "Maksymalna wartość to {max}" }, max: 80 },
  { key: "chrome.scale", context: "Scale error", text: { en: "Choose a value on the scale", pl: "Wybierz wartość ze skali" }, max: 80 },
  { key: "chrome.choose_one", context: "Single choice error", text: { en: "Choose an option from the list", pl: "Wybierz opcję z listy" }, max: 80 },
  { key: "chrome.choose_many", context: "Multiple choice error", text: { en: "Choose options from the list", pl: "Wybierz opcje z listy" }, max: 80 },
  { key: "chrome.date", context: "Date error", text: { en: "Enter a date", pl: "Podaj datę" }, max: 80 },
  { key: "chrome.ranking", context: "Ranking error", text: { en: "Rank every item", pl: "Ułóż wszystkie pozycje" }, max: 80 },
  { key: "chrome.matrix_row", context: "Matrix error", text: { en: "Rate every row", pl: "Oceń każdy wiersz" }, max: 80 },
  { key: "chrome.matrix_bad", context: "Matrix answer error", text: { en: "That answer is not valid", pl: "Nieprawidłowa odpowiedź" }, max: 80 },
  { key: "chrome.maxdiff_incomplete", context: "Incomplete MaxDiff", text: { en: "In each set, mark the most and least important trait", pl: "W każdym zestawie wskaż najważniejszą i najmniej ważną cechę" }, max: 180 },
  { key: "chrome.maxdiff_best", context: "MaxDiff — most important", text: { en: "Most important", pl: "Najważniejsze" }, max: 40 },
  { key: "chrome.maxdiff_worst", context: "MaxDiff — least important", text: { en: "Least important", pl: "Najmniej ważne" }, max: 40 },
  { key: "chrome.maxdiff_set", context: "MaxDiff — set number", text: { en: "Set {current} of {total}", pl: "Zestaw {current} z {total}" }, max: 80 },
  { key: "chrome.maxdiff_hint", context: "MaxDiff — instruction", text: { en: "Mark the most and least important trait.", pl: "Wskaż najważniejszą i najmniej ważną cechę." }, max: 160 },
  { key: "chrome.maxdiff_prev", context: "MaxDiff — previous set", text: { en: "Previous set", pl: "Poprzedni zestaw" }, max: 40 },
  { key: "chrome.maxdiff_next", context: "MaxDiff — next set", text: { en: "Next set", pl: "Następny zestaw" }, max: 40 },
  { key: "chrome.maxdiff_empty", context: "MaxDiff — too few traits", text: { en: "Add at least three traits.", pl: "Dodaj przynajmniej trzy cechy." }, max: 120 },
  { key: "chrome.nps_low", context: "NPS — low label", text: { en: "Not at all likely", pl: "Wcale nie polecam" }, max: 60 },
  { key: "chrome.nps_high", context: "NPS — high label", text: { en: "Extremely likely", pl: "Zdecydowanie polecam" }, max: 60 },
  { key: "chrome.rank_up", context: "Ranking — move up", text: { en: "Up", pl: "Wyżej" }, max: 40 },
  { key: "chrome.rank_down", context: "Ranking — move down", text: { en: "Down", pl: "Niżej" }, max: 40 },
  { key: "chrome.password_prompt", context: "Password — description", text: { en: "This survey is password protected.", pl: "Ta ankieta jest chroniona hasłem." }, max: 120 },
  { key: "chrome.password_placeholder", context: "Password — field", text: { en: "Access password", pl: "Hasło dostępu" }, max: 60 },
  { key: "chrome.password_enter", context: "Password — button", text: { en: "Enter", pl: "Wejdź" }, max: 40 },
  { key: "chrome.password_checking", context: "Password — checking", text: { en: "Checking…", pl: "Sprawdzanie…" }, max: 40 },
  { key: "chrome.password_bad", context: "Password — error", text: { en: "Incorrect password", pl: "Nieprawidłowe hasło" }, max: 80 },
  { key: "chrome.password_required", context: "Password — missing", text: { en: "Enter the access password", pl: "Podaj hasło dostępu" }, max: 80 },
  { key: "chrome.closed_no_questions", context: "Survey without questions", text: { en: "This survey has no questions.", pl: "Ta ankieta nie ma pytań." }, max: 120 },
  { key: "chrome.closed_draft", context: "Survey not open", text: { en: "This survey is not open yet.", pl: "Ta ankieta nie jest jeszcze otwarta." }, max: 120 },
  { key: "chrome.closed_survey", context: "Survey closed", text: { en: "This survey is closed.", pl: "Ta ankieta jest zamknięta." }, max: 120 },
  { key: "chrome.closed_collector", context: "Collector turned off", text: { en: "This collector is turned off.", pl: "To zbieranie odpowiedzi jest wyłączone." }, max: 120 },
  { key: "chrome.closed_deadline", context: "Deadline passed", text: { en: "The deadline for responses has passed.", pl: "Minął termin zbierania odpowiedzi." }, max: 120 },
  { key: "chrome.closed_limit", context: "Response limit", text: { en: "The response limit has been reached.", pl: "Osiągnięto limit odpowiedzi." }, max: 120 },
  { key: "chrome.closed_invite", context: "Missing invitation", text: { en: "Open the survey from your personal invitation link.", pl: "Otwórz ankietę z osobistego linku z zaproszenia." }, max: 160 },
  { key: "chrome.closed_invite_bad", context: "Bad invitation", text: { en: "This invitation link is not valid.", pl: "Ten link zaproszenia jest nieprawidłowy." }, max: 160 },
  { key: "chrome.closed_done", context: "Already completed", text: { en: "This survey has already been completed.", pl: "Ta ankieta została już wypełniona." }, max: 120 },
  { key: "chrome.closed_code", context: "One-time code used", text: { en: "This code has already been used.", pl: "Ten kod został już użyty." }, max: 120 },
  { key: "chrome.fill_required", context: "Missing answers", text: { en: "Answer the required questions", pl: "Uzupełnij wymagane pytania" }, max: 120 },
  { key: "chrome.no_questions", context: "Save error — no questions", text: { en: "The survey has no questions", pl: "Ankieta nie ma pytań" }, max: 120 },
  { key: "chrome.bad_path", context: "Save error — path", text: { en: "That path is not valid", pl: "Nieprawidłowa ścieżka" }, max: 80 },
  { key: "chrome.bad_start", context: "Save error — start", text: { en: "The survey did not start correctly", pl: "Nieprawidłowy początek ankiety" }, max: 120 },
  { key: "chrome.loop_rule", context: "Save error — loop", text: { en: "A rule loops", pl: "Reguła tworzy pętlę" }, max: 80 },
  { key: "chrome.unknown_page", context: "Save error — page", text: { en: "Unknown page", pl: "Nieznana strona" }, max: 80 },
  { key: "chrome.not_finished", context: "Save error — not finished", text: { en: "The survey was not finished", pl: "Ankieta nie została ukończona" }, max: 120 },
  { key: "chrome.bad_step", context: "Save error — step", text: { en: "That step is not valid", pl: "Nieprawidłowe przejście" }, max: 80 },
  { key: "chrome.language", context: "Language switch label", text: { en: "Language", pl: "Język" }, max: 40 },
  { key: "chrome.media_start", context: "Recording — start", text: { en: "Record", pl: "Nagraj" }, max: 40 },
  { key: "chrome.media_stop", context: "Recording — stop", text: { en: "Stop", pl: "Zatrzymaj" }, max: 40 },
  { key: "chrome.media_again", context: "Recording — again", text: { en: "Record again", pl: "Nagraj ponownie" }, max: 40 },
  { key: "chrome.media_uploading", context: "Recording — uploading", text: { en: "Uploading the recording…", pl: "Wysyłanie nagrania…" }, max: 60 },
  { key: "chrome.media_saved", context: "Recording — saved", text: { en: "Recording saved", pl: "Nagranie zapisane" }, max: 60 },
  { key: "chrome.media_denied", context: "Recording — permission denied", text: { en: "Allow the microphone or camera", pl: "Zezwól na mikrofon albo kamerę" }, max: 80 },
  { key: "chrome.media_unsupported", context: "Recording — unsupported", text: { en: "This browser cannot record", pl: "Ta przeglądarka nie nagrywa" }, max: 80 },
  { key: "chrome.media_failed", context: "Recording — upload failed", text: { en: "Could not upload the recording", pl: "Nie udało się wysłać nagrania" }, max: 80 },
  { key: "chrome.media_too_big", context: "Recording — too large", text: { en: "The recording is too large", pl: "Nagranie jest za duże" }, max: 80 },
  { key: "chrome.media_short", context: "Recording — too short", text: { en: "The recording is too short", pl: "Nagranie jest za krótkie" }, max: 80 },
  { key: "chrome.media_missing", context: "Recording — missing", text: { en: "Record an answer", pl: "Nagraj odpowiedź" }, max: 80 },
  { key: "chrome.media_limit", context: "Recording — time limit", text: { en: "At most {max} s", pl: "Maksymalnie {max} s" }, max: 40 },
  { key: "chrome.file_choose", context: "File — choose", text: { en: "Choose a file", pl: "Wybierz plik" }, max: 40 },
  { key: "chrome.file_add", context: "File — add another", text: { en: "Add another", pl: "Dodaj kolejny" }, max: 40 },
  { key: "chrome.file_remove", context: "File — remove", text: { en: "Remove", pl: "Usuń" }, max: 40 },
  { key: "chrome.file_uploading", context: "File — uploading", text: { en: "Uploading the file…", pl: "Wysyłanie pliku…" }, max: 60 },
  { key: "chrome.file_failed", context: "File — upload failed", text: { en: "Could not upload the file", pl: "Nie udało się wysłać pliku" }, max: 80 },
  { key: "chrome.file_too_big", context: "File — too large", text: { en: "The file is too large", pl: "Plik jest za duży" }, max: 80 },
  { key: "chrome.file_type", context: "File — bad extension", text: { en: "That file type is not allowed", pl: "Niedozwolone rozszerzenie" }, max: 80 },
  { key: "chrome.file_count", context: "File — too many", text: { en: "Too many files", pl: "Za dużo plików" }, max: 80 },
  { key: "chrome.file_missing", context: "File — missing", text: { en: "Add a file", pl: "Dodaj plik" }, max: 80 },
  { key: "chrome.file_size_limit", context: "File — size limit", text: { en: "At most {max} MB", pl: "Maksymalnie {max} MB" }, max: 40 },
  { key: "chrome.file_count_limit", context: "File — count limit", text: { en: "Number of files: {max}", pl: "Liczba plików: {max}" }, max: 40 },
  { key: "chrome.probe_wait", context: "Follow-up — waiting", text: { en: "Just a moment…", pl: "Chwileczkę…" }, max: 40 },
  { key: "chrome.probe_failed", context: "Follow-up — error", text: { en: "Could not ask a follow-up. Try again.", pl: "Nie udało się dopytać. Spróbuj ponownie." }, max: 120 },
  { key: "chrome.probe_skip", context: "Follow-up — skip", text: { en: "Continue without a follow-up", pl: "Kontynuuj bez dopytania" }, max: 80 },
  { key: "chrome.probe_retry", context: "Follow-up — retry", text: { en: "Try again", pl: "Spróbuj ponownie" }, max: 40 },
  { key: "chrome.probe_you", context: "Follow-up — respondent", text: { en: "You", pl: "Ty" }, max: 40 },
  { key: "chrome.probe_agent", context: "Follow-up — model", text: { en: "Follow-up", pl: "Dopytanie" }, max: 40 },
  { key: "chrome.survey_unavailable", context: "Shell error — unavailable", text: { en: "Survey temporarily unavailable", pl: "Ankieta chwilowo niedostępna" }, max: 120 },
  { key: "chrome.open_failed", context: "Shell error — open failed", text: { en: "Could not open the survey.", pl: "Nie udało się otworzyć ankiety." }, max: 120 },
  { key: "chrome.survey_not_found", context: "Shell error — not found", text: { en: "Survey not found", pl: "Nie znaleziono ankiety" }, max: 120 },
  { key: "chrome.link_inactive", context: "Shell error — bad link", text: { en: "This link does not lead to active collection.", pl: "Ten link nie prowadzi do aktywnego zbierania." }, max: 160 },
  { key: "chrome.self_fill", context: "Captcha gate — human check", text: { en: "Confirm that you are completing this survey yourself.", pl: "Potwierdź, że wypełniasz ankietę samodzielnie." }, max: 160 },
  { key: "chrome.footer_tagline", context: "Public survey footer", text: { en: "You are responding. Create your own AI survey at", pl: "Właśnie odpowiadasz. Zrób własną ankietę z AI na" }, max: 160 },
];

function chromePhrase(item, lang) {
  const text = item?.text;
  if (!text) return "";
  if (typeof text === "string") return text;
  if (lang === "pl") return text.pl || text.en || "";
  return text.en || "";
}

const ANSWER_KEYS = {
  required: "chrome.required",
  maxdiff: "chrome.maxdiff_incomplete",
  email: "chrome.email",
  number: "chrome.number",
  scale: "chrome.scale",
  choose_one: "chrome.choose_one",
  choose_many: "chrome.choose_many",
  date: "chrome.date",
  ranking: "chrome.ranking",
  matrix_row: "chrome.matrix_row",
  matrix_bad: "chrome.matrix_bad",
  media: "chrome.media_missing",
  file: "chrome.file_missing",
  file_type: "chrome.file_type",
  file_size: "chrome.file_too_big",
  file_count: "chrome.file_count",
};

export function isLanguage(code) {
  return LANGUAGE_MAP.has(String(code || "").toLowerCase());
}

export function languageName(code) {
  return LANGUAGE_MAP.get(String(code || "").toLowerCase())?.name || String(code || "");
}

export function languageEnglish(code) {
  return LANGUAGE_MAP.get(String(code || "").toLowerCase())?.english || String(code || "");
}

export function languageCookieName(slug) {
  const clean = String(slug || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
  return `wa_lang_${clean || "ankieta"}`;
}

export function rememberLocale(slug, locale) {
  if (!slug || typeof document === "undefined") return;
  const name = languageCookieName(slug);
  document.cookie = `${name}=${encodeURIComponent(locale)}; path=/; max-age=31536000; samesite=lax`;
}

export function chromeText(key, lang = "en") {
  const item = CHROME.find((entry) => entry.key === key);
  return item ? chromePhrase(item, lang) : "";
}

export function interpolate(text, vars) {
  return String(text ?? "").replace(/\{(page|total|min|max|current)\}/g, (match, name) =>
    vars && vars[name] != null ? String(vars[name]) : match
  );
}

export function answerText(code, t) {
  const value = String(code || "");
  if (value.startsWith("min:")) return t("chrome.min", { min: value.slice(4) });
  if (value.startsWith("max:")) return t("chrome.max", { max: value.slice(4) });
  const key = ANSWER_KEYS[value];
  return key ? t(key) : value;
}

function clip(text, max = 42) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

function cleanStored(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const text = clampText(entry.text, 4000);
  if (!text) return null;
  return {
    text,
    source: clampText(entry.source, 4000),
    origin: entry.origin === "manual" ? "manual" : "auto",
  };
}

export function normalizeI18n(input) {
  const source = isLanguage(input?.source) ? String(input.source).toLowerCase() : "en";
  const locales = [];
  for (const code of Array.isArray(input?.locales) ? input.locales : []) {
    const next = String(code || "").toLowerCase();
    if (isLanguage(next) && !locales.includes(next)) locales.push(next);
  }
  if (!locales.includes(source)) locales.unshift(source);
  const kept = locales.slice(0, MAX_LOCALES);
  const raw = input?.translations && typeof input.translations === "object" && !Array.isArray(input.translations) ? input.translations : {};
  const translations = {};
  for (const code of kept) {
    const bucket = raw[code];
    if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) continue;
    const next = {};
    for (const [key, entry] of Object.entries(bucket)) {
      if (!KEY_RE.test(key)) continue;
      const clean = cleanStored(entry);
      if (clean) next[key] = clean;
    }
    if (Object.keys(next).length) translations[code] = next;
  }
  return { source, locales: kept, translations };
}

export function stringCatalog(content, sourceLang) {
  const list = [];
  const title = String(content?.title || "").trim();
  const description = String(content?.description || "").trim();
  list.push({ key: "survey.title", group: "Ankieta", context: "Tytuł ankiety", text: title, max: 200, kind: "content" });
  if (description) {
    list.push({ key: "survey.description", group: "Ankieta", context: "Opis ankiety", text: description, max: 4000, kind: "content" });
  }
  const theme = { ...defaultTheme(), ...(content?.theme || {}) };
  list.push(
    { key: "theme.buttonText", group: "Wygląd", context: "Tekst przycisku dalej", text: String(theme.buttonText || "").trim(), max: 40, kind: "content" },
    { key: "theme.thankYouTitle", group: "Wygląd", context: "Tytuł podziękowania", text: String(theme.thankYouTitle || "").trim(), max: 120, kind: "content" },
    { key: "theme.thankYouText", group: "Wygląd", context: "Treść podziękowania", text: String(theme.thankYouText || "").trim(), max: 500, kind: "content" },
    { key: "theme.screenOutTitle", group: "Wygląd", context: "Tytuł screen-outu", text: String(theme.screenOutTitle || "").trim(), max: 120, kind: "content" },
    { key: "theme.screenOutText", group: "Wygląd", context: "Treść screen-outu", text: String(theme.screenOutText || "").trim(), max: 500, kind: "content" }
  );
  let questionNumber = 0;
  (content?.pages || []).forEach((page, pageIndex) => {
    const pageDescription = String(page?.description || "").trim();
    const pageLabel = `Strona ${pageIndex + 1}`;
    if (page?.id && pageDescription) {
      list.push({
        key: `page.${page.id}.description`,
        group: "Strony i pytania",
        context: `${pageLabel} — opis`,
        text: pageDescription,
        max: 1000,
        kind: "content",
      });
    }
    for (const question of page?.questions || []) {
      if (question?.type === "html") continue;
      if (question?.type === "text") {
        const blockTitle = String(question?.title || "").trim();
        const blockDescription = String(question?.description || "").trim();
        if (question?.id && blockTitle) {
          list.push({
            key: `question.${question.id}.title`,
            group: "Strony i pytania",
            context: "Paragraf — tytuł",
            text: blockTitle,
            max: 500,
            kind: "content",
          });
        }
        if (question?.id && blockDescription) {
          list.push({
            key: `question.${question.id}.description`,
            group: "Strony i pytania",
            context: "Paragraf — opis",
            text: blockDescription,
            max: 4000,
            kind: "content",
          });
        }
        continue;
      }
      questionNumber += 1;
      const label = `Pytanie ${questionNumber}`;
      const questionTitle = String(question?.title || "").trim();
      const questionDescription = String(question?.description || "").trim();
      if (question?.id && questionTitle) {
        list.push({
          key: `question.${question.id}.title`,
          group: "Strony i pytania",
          context: `${label} — treść`,
          text: questionTitle,
          max: 500,
          kind: "content",
        });
      }
      if (question?.id && questionDescription) {
        list.push({
          key: `question.${question.id}.description`,
          group: "Strony i pytania",
          context: `${label} — opis`,
          text: questionDescription,
          max: 1000,
          kind: "content",
        });
      }
      const lists = [
        ["opcja", question?.options],
        ["wiersz", question?.rows],
        ["kolumna", question?.columns],
      ];
      for (const [kind, items] of lists) {
        for (const item of items || []) {
          const itemText = String(item?.label || "").trim();
          if (!question?.id || !item?.id || !itemText) continue;
          list.push({
            key: `option.${item.id}.label`,
            group: "Strony i pytania",
            context: `${label} — ${kind} „${clip(itemText)}”`,
            text: itemText,
            max: 300,
            kind: "content",
          });
        }
      }
    }
  });
  const chromeLang = isLanguage(sourceLang) ? sourceLang : isLanguage(content?.i18n?.source) ? content.i18n.source : "en";
  for (const item of CHROME) {
    list.push({
      key: item.key,
      context: item.context,
      max: item.max,
      text: chromePhrase(item, chromeLang),
      group: "Komunikaty",
      kind: "chrome",
    });
  }
  return list;
}

export function columnLocales(i18n) {
  const extra = i18n.locales.filter((code) => code !== i18n.source);
  if (i18n.source !== "pl") return [...new Set([i18n.source, ...extra])];
  return extra;
}

export function applicableColumns(entry, i18n) {
  const columns = columnLocales(i18n);
  if (entry.kind === "chrome") return columns.filter((code) => code !== "pl");
  return columns.filter((code) => code !== i18n.source);
}

export function phraseStatus(entry, sourceText) {
  if (!entry || !String(entry.text || "").trim()) return "missing";
  if (String(entry.source ?? "") !== sourceText) return "stale";
  return entry.origin === "manual" ? "manual" : "auto";
}

export function pruneTranslations(i18n, catalog) {
  const byKey = new Map(catalog.map((entry) => [entry.key, entry]));
  const translations = {};
  for (const code of i18n.locales) {
    const bucket = i18n.translations[code] || {};
    const next = {};
    for (const [key, stored] of Object.entries(bucket)) {
      const entry = byKey.get(key);
      if (!entry || !applicableColumns(entry, i18n).includes(code)) continue;
      const text = clampText(stored.text, entry.max);
      if (!text) continue;
      next[key] = { text, source: clampText(stored.source, entry.max), origin: stored.origin === "manual" ? "manual" : "auto" };
    }
    if (Object.keys(next).length) translations[code] = next;
  }
  return { ...i18n, translations };
}

export function saveLanguages(i18n, catalog, { source, locales }) {
  const nextSource = isLanguage(source) ? String(source).toLowerCase() : i18n.source;
  const list = [];
  for (const code of Array.isArray(locales) ? locales : i18n.locales) {
    const next = String(code || "").toLowerCase();
    if (isLanguage(next) && !list.includes(next)) list.push(next);
  }
  if (!list.includes(nextSource)) list.unshift(nextSource);
  if (list.length > MAX_LOCALES) return { error: "Można włączyć najwyżej 12 języków" };
  const translations = {};
  for (const code of list) {
    if (i18n.translations[code]) translations[code] = i18n.translations[code];
  }
  return { i18n: pruneTranslations({ source: nextSource, locales: list, translations }, catalog) };
}

export function savePhrase(i18n, catalog, { key, locale, text }) {
  const entry = catalog.find((item) => item.key === key);
  if (!entry) return { error: "Nie znaleziono frazy" };
  const code = String(locale || "").toLowerCase();
  if (!applicableColumns(entry, i18n).includes(code)) return { error: "Tego tekstu nie tłumaczy się na ten język" };
  const translations = { ...i18n.translations };
  const bucket = { ...(translations[code] || {}) };
  const next = clampText(text, entry.max);
  if (!next) delete bucket[key];
  else bucket[key] = { text: next, source: entry.text, origin: "manual" };
  if (Object.keys(bucket).length) translations[code] = bucket;
  else delete translations[code];
  return { i18n: { ...i18n, translations } };
}

export function autoQueue(catalog, i18n, locale) {
  const code = String(locale || "").toLowerCase();
  const items = [];
  for (const entry of catalog) {
    if (!entry.text || !applicableColumns(entry, i18n).includes(code)) continue;
    const stored = i18n.translations[code]?.[entry.key];
    const status = phraseStatus(stored, entry.text);
    if (status === "missing" || (status === "stale" && stored?.origin !== "manual")) {
      items.push({ key: entry.key, text: entry.text, max: entry.max, from: i18n.source });
    }
  }
  return items;
}

export function applyTranslated(i18n, locale, items, texts) {
  const code = String(locale || "").toLowerCase();
  const bucket = { ...(i18n.translations[code] || {}) };
  let translated = 0;
  for (const item of items) {
    const text = clampText(texts[item.key], item.max);
    if (!text || !keepsPlaceholders(item.text, text)) continue;
    bucket[item.key] = { text, source: item.text, origin: "auto" };
    translated += 1;
  }
  const translations = { ...i18n.translations };
  if (Object.keys(bucket).length) translations[code] = bucket;
  return { i18n: { ...i18n, translations }, translated };
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keepsPlaceholders(source, translated) {
  const chrome = PLACEHOLDERS.every((name) => !source.includes(`{${name}}`) || translated.includes(`{${name}}`));
  if (!chrome) return false;
  const tokens = [...String(source || "").matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((match) => match[1].trim());
  return tokens.every((token) => new RegExp(`\\{\\{\\s*${escapeRegExp(token)}\\s*\\}\\}`).test(translated));
}

export function languagePayload(content, stored, hasUnpublishedChanges = false) {
  const i18n = normalizeI18n(stored);
  const catalog = stringCatalog(content, i18n.source);
  const columns = columnLocales(i18n);
  return {
    source: i18n.source,
    locales: i18n.locales,
    languages: LANGUAGES.map(({ code, name }) => ({ code, name })),
    columns,
    hasUnpublishedChanges: Boolean(hasUnpublishedChanges),
    entries: catalog.map((entry) => {
      const values = {};
      for (const code of applicableColumns(entry, i18n)) {
        const storedEntry = i18n.translations[code]?.[entry.key];
        values[code] = {
          text: storedEntry?.text || "",
          status: phraseStatus(storedEntry, entry.text),
        };
      }
      return { key: entry.key, group: entry.group, context: entry.context, source: entry.text, values };
    }),
  };
}

function messagesFor(catalog, i18n, locale) {
  const bucket = i18n.translations[locale] || {};
  const dict = {};
  for (const entry of catalog) {
    if (!applicableColumns(entry, i18n).includes(locale)) continue;
    const storedEntry = bucket[entry.key];
    if (!storedEntry?.text || storedEntry.source !== entry.text) continue;
    dict[entry.key] = storedEntry.text;
  }
  return dict;
}

export function publicBundle(content, stored) {
  const i18n = normalizeI18n(stored);
  const catalog = stringCatalog(content, i18n.source);
  const messages = {};
  for (const code of columnLocales(i18n)) messages[code] = messagesFor(catalog, i18n, code);
  return {
    source: i18n.source,
    locales: i18n.locales.map((code) => ({ code, name: languageName(code) })),
    messages,
  };
}

function matchAccept(header, allowed) {
  const parts = String(header || "")
    .split(",")
    .map((part) => {
      const [tagRaw, ...params] = part.trim().split(";");
      const qParam = params.find((item) => item.trim().startsWith("q="));
      const q = qParam ? Number(qParam.split("=")[1]) : 1;
      return { tag: tagRaw.trim().toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((part) => part.tag)
    .sort((left, right) => right.q - left.q);
  for (const part of parts) {
    if (allowed.has(part.tag)) return part.tag;
    const base = part.tag.split("-")[0];
    if (allowed.has(base)) return base;
  }
  return "";
}

export function chooseLocale({ locales, source, requested, cookie, acceptLanguage } = {}) {
  const codes = (Array.isArray(locales) ? locales : [])
    .map((item) => (typeof item === "string" ? item : item?.code))
    .map((code) => String(code || "").toLowerCase())
    .filter((code) => isLanguage(code));
  const fallback = isLanguage(source) ? String(source).toLowerCase() : codes[0] || "en";
  const allowed = new Set(codes.length ? codes : [fallback]);
  const pick = (value) => {
    const code = String(value || "").trim().toLowerCase();
    return allowed.has(code) ? code : "";
  };
  return pick(requested) || pick(decodeCookie(cookie)) || matchAccept(acceptLanguage, allowed) || fallback;
}

function decodeCookie(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch {
    return String(value || "");
  }
}

export function translator(bundle, locale) {
  const source = isLanguage(bundle?.source) ? bundle.source : "en";
  const locales = (Array.isArray(bundle?.locales) ? bundle.locales : [{ code: source, name: languageName(source) }])
    .map((item) => (typeof item === "string" ? { code: item, name: languageName(item) } : item))
    .filter((item) => item?.code && isLanguage(item.code));
  if (!locales.some((item) => item.code === source)) locales.unshift({ code: source, name: languageName(source) });
  const code = locales.some((item) => item.code === locale) ? locale : source;
  const dict = bundle?.messages?.[code] || {};
  const t = (key, vars) => interpolate(dict[key] || chromeText(key, code) || chromeText(key, "en"), vars);
  const field = (key, fallback) => (code !== source && dict[key] ? dict[key] : fallback ?? "");
  return { locale: code, source, locales, t, field };
}

export function localizedSurvey(survey, locale) {
  const copy = translator(survey?.i18n, locale);
  if (copy.locale === copy.source) return { survey, locale: copy.locale, t: copy.t, locales: copy.locales };
  const field = copy.field;
  const pages = (survey.pages || []).map((page) => ({
    ...page,
    title: page.title,
    description: field(`page.${page.id}.description`, page.description),
    questions: (page.questions || []).map((question) => ({
      ...question,
      title: field(`question.${question.id}.title`, question.title),
      description: field(`question.${question.id}.description`, question.description),
      options: (question.options || []).map((item) => ({ ...item, label: field(`option.${item.id}.label`, item.label) })),
      rows: (question.rows || []).map((item) => ({ ...item, label: field(`option.${item.id}.label`, item.label) })),
      columns: (question.columns || []).map((item) => ({ ...item, label: field(`option.${item.id}.label`, item.label) })),
    })),
  }));
  return {
    survey: {
      ...survey,
      title: field("survey.title", survey.title),
      description: field("survey.description", survey.description),
      pages,
      theme: {
        ...survey.theme,
        buttonText: field("theme.buttonText", survey.theme?.buttonText),
        thankYouTitle: field("theme.thankYouTitle", survey.theme?.thankYouTitle),
        thankYouText: field("theme.thankYouText", survey.theme?.thankYouText),
        screenOutTitle: field("theme.screenOutTitle", survey.theme?.screenOutTitle),
        screenOutText: field("theme.screenOutText", survey.theme?.screenOutText),
      },
    },
    locale: copy.locale,
    t: copy.t,
    locales: copy.locales,
  };
}

export function textFor(content, stored, locale, key, vars) {
  const bundle = publicBundle(content, stored);
  const { t } = translator(bundle, chooseLocale({ locales: bundle.locales, source: bundle.source, requested: locale }));
  return t(key, vars);
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  if (/[";\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

export function translationCsv(content, stored) {
  const i18n = normalizeI18n(stored);
  const catalog = stringCatalog(content, i18n.source);
  const columns = columnLocales(i18n);
  const header = ["key", "context", "source", ...columns];
  const lines = [header.map(csvCell).join(";")];
  for (const entry of catalog) {
    const applicable = new Set(applicableColumns(entry, i18n));
    const cells = [
      entry.key,
      entry.context,
      entry.text,
      ...columns.map((code) => (applicable.has(code) ? i18n.translations[code]?.[entry.key]?.text || "" : "")),
    ];
    lines.push(cells.map(csvCell).join(";"));
  }
  return `\uFEFF${lines.join("\n")}`;
}

function unescapeCell(value) {
  const text = String(value ?? "").trim();
  if (text.startsWith("'") && /^[=+\-@]/.test(text.slice(1))) return text.slice(1);
  return text;
}

export function applyTranslationCsv(text, content, stored) {
  const rows = parseCsvTable(text);
  if (!rows.length) return { error: "Plik CSV jest pusty" };
  if (rows.length > 5000) return { error: "Plik CSV ma za dużo wierszy" };
  const header = rows[0].map((item) => String(item || "").trim().toLowerCase());
  const keyIndex = header.indexOf("key");
  if (keyIndex < 0) return { error: "W pliku CSV brakuje kolumny key" };
  const i18n = normalizeI18n(stored);
  const catalog = stringCatalog(content, i18n.source);
  const byKey = new Map(catalog.map((entry) => [entry.key, entry]));
  const columns = columnLocales(i18n).filter((code) => header.includes(code));
  const translations = { ...i18n.translations };
  let updated = 0;
  let skipped = 0;
  for (const row of rows.slice(1)) {
    const key = String(row[keyIndex] || "").trim();
    const entry = byKey.get(key);
    if (!entry) {
      skipped += 1;
      continue;
    }
    const applicable = new Set(applicableColumns(entry, i18n));
    let wrote = false;
    for (const code of columns) {
      if (!applicable.has(code)) continue;
      const raw = unescapeCell(row[header.indexOf(code)]);
      if (!raw) continue;
      const next = clampText(raw, entry.max);
      if (!next) continue;
      const bucket = { ...(translations[code] || {}) };
      bucket[key] = { text: next, source: entry.text, origin: "manual" };
      translations[code] = bucket;
      wrote = true;
    }
    if (wrote) updated += 1;
    else skipped += 1;
  }
  return { i18n: { ...i18n, translations }, updated, skipped };
}

export function translationChunks(items, limit = 30, chars = 8000) {
  const chunks = [];
  let current = [];
  let size = 0;
  for (const item of items) {
    const weight = item.text.length + item.key.length;
    if (current.length && (current.length >= limit || size + weight > chars)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += weight;
  }
  if (current.length) chunks.push(current);
  return chunks;
}
