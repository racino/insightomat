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
  { key: "chrome.back", context: "Przycisk wstecz", text: "Wstecz", max: 40 },
  { key: "chrome.submit", context: "Przycisk wyślij", text: "Wyślij", max: 40 },
  { key: "chrome.sending", context: "Przycisk podczas wysyłania", text: "Wysyłanie…", max: 40 },
  { key: "chrome.finish", context: "Przycisk zakończenia podglądu", text: "Zakończ", max: 40 },
  { key: "chrome.page", context: "Numer strony", text: "Strona {page} z {total}", max: 80 },
  { key: "chrome.preview", context: "Pasek podglądu", text: "Podgląd — odpowiedzi nie są zapisywane", max: 120 },
  { key: "chrome.empty", context: "Ankieta bez pytań", text: "Ta ankieta nie ma jeszcze pytań.", max: 160 },
  { key: "chrome.loop", context: "Błąd pętli w podglądzie", text: "Reguła tworzy pętlę. Zmień logikę albo odpowiedź.", max: 180 },
  { key: "chrome.again", context: "Przycisk ponownego wypełnienia", text: "Wypełnij ponownie", max: 60 },
  { key: "chrome.choose", context: "Pusta pozycja listy", text: "Wybierz", max: 40 },
  { key: "chrome.branch_search", context: "Wybór oddziału — pole szukania", text: "Szukaj oddziału", max: 60 },
  { key: "chrome.branch_empty", context: "Wybór oddziału — brak katalogu", text: "Brak oddziałów do wyboru", max: 80 },
  { key: "chrome.branch_none", context: "Wybór oddziału — puste wyszukiwanie", text: "Nie znaleziono oddziału", max: 80 },
  { key: "chrome.branch_geo", context: "Wybór oddziału — geolokalizacja", text: "Użyj mojej lokalizacji", max: 60 },
  { key: "chrome.branch_geo_wait", context: "Wybór oddziału — czekanie na lokalizację", text: "Ustalam położenie…", max: 60 },
  { key: "chrome.branch_geo_denied", context: "Wybór oddziału — brak lokalizacji", text: "Nie udało się odczytać lokalizacji", max: 80 },
  { key: "chrome.branch_clear", context: "Wybór oddziału — czyszczenie", text: "Wyczyść", max: 40 },
  { key: "chrome.branch_stale", context: "Wybór oddziału — brak na liście", text: "Ten oddział nie jest już na liście", max: 80 },
  { key: "chrome.required", context: "Pytanie wymagane", text: "To pytanie jest wymagane", max: 120 },
  { key: "chrome.email", context: "Błąd adresu e-mail", text: "Podaj poprawny adres e-mail", max: 120 },
  { key: "chrome.number", context: "Błąd liczby", text: "Podaj liczbę", max: 80 },
  { key: "chrome.min", context: "Za mała liczba", text: "Minimalna wartość to {min}", max: 80 },
  { key: "chrome.max", context: "Za duża liczba", text: "Maksymalna wartość to {max}", max: 80 },
  { key: "chrome.scale", context: "Błąd skali", text: "Wybierz wartość ze skali", max: 80 },
  { key: "chrome.choose_one", context: "Błąd jednego wyboru", text: "Wybierz opcję z listy", max: 80 },
  { key: "chrome.choose_many", context: "Błąd wielu wyborów", text: "Wybierz opcje z listy", max: 80 },
  { key: "chrome.date", context: "Błąd daty", text: "Podaj datę", max: 80 },
  { key: "chrome.ranking", context: "Błąd rankingu", text: "Ułóż wszystkie pozycje", max: 80 },
  { key: "chrome.matrix_row", context: "Błąd macierzy", text: "Oceń każdy wiersz", max: 80 },
  { key: "chrome.matrix_bad", context: "Błąd odpowiedzi macierzy", text: "Nieprawidłowa odpowiedź", max: 80 },
  { key: "chrome.maxdiff_incomplete", context: "Niedokończony MaxDiff", text: "W każdym zestawie wskaż najważniejszą i najmniej ważną cechę", max: 180 },
  { key: "chrome.maxdiff_best", context: "MaxDiff — najważniejsze", text: "Najważniejsze", max: 40 },
  { key: "chrome.maxdiff_worst", context: "MaxDiff — najmniej ważne", text: "Najmniej ważne", max: 40 },
  { key: "chrome.maxdiff_set", context: "MaxDiff — numer zestawu", text: "Zestaw {current} z {total}", max: 80 },
  { key: "chrome.maxdiff_hint", context: "MaxDiff — polecenie", text: "Wskaż najważniejszą i najmniej ważną cechę.", max: 160 },
  { key: "chrome.maxdiff_prev", context: "MaxDiff — poprzedni zestaw", text: "Poprzedni zestaw", max: 40 },
  { key: "chrome.maxdiff_next", context: "MaxDiff — następny zestaw", text: "Następny zestaw", max: 40 },
  { key: "chrome.maxdiff_empty", context: "MaxDiff — za mało cech", text: "Dodaj przynajmniej trzy cechy.", max: 120 },
  { key: "chrome.nps_low", context: "NPS — lewy opis", text: "Wcale nie polecam", max: 60 },
  { key: "chrome.nps_high", context: "NPS — prawy opis", text: "Zdecydowanie polecam", max: 60 },
  { key: "chrome.rank_up", context: "Ranking — wyżej", text: "Wyżej", max: 40 },
  { key: "chrome.rank_down", context: "Ranking — niżej", text: "Niżej", max: 40 },
  { key: "chrome.password_prompt", context: "Hasło — opis", text: "Ta ankieta jest chroniona hasłem.", max: 120 },
  { key: "chrome.password_placeholder", context: "Hasło — pole", text: "Hasło dostępu", max: 60 },
  { key: "chrome.password_enter", context: "Hasło — przycisk", text: "Wejdź", max: 40 },
  { key: "chrome.password_checking", context: "Hasło — sprawdzanie", text: "Sprawdzanie…", max: 40 },
  { key: "chrome.password_bad", context: "Hasło — błąd", text: "Nieprawidłowe hasło", max: 80 },
  { key: "chrome.password_required", context: "Hasło — brak", text: "Podaj hasło dostępu", max: 80 },
  { key: "chrome.closed_no_questions", context: "Ankieta bez pytań", text: "Ta ankieta nie ma pytań.", max: 120 },
  { key: "chrome.closed_draft", context: "Ankieta nieotwarta", text: "Ta ankieta nie jest jeszcze otwarta.", max: 120 },
  { key: "chrome.closed_survey", context: "Ankieta zamknięta", text: "Ta ankieta jest zamknięta.", max: 120 },
  { key: "chrome.closed_collector", context: "Zbieranie wyłączone", text: "To zbieranie odpowiedzi jest wyłączone.", max: 120 },
  { key: "chrome.closed_deadline", context: "Minął termin", text: "Minął termin zbierania odpowiedzi.", max: 120 },
  { key: "chrome.closed_limit", context: "Limit odpowiedzi", text: "Osiągnięto limit odpowiedzi.", max: 120 },
  { key: "chrome.closed_invite", context: "Brak zaproszenia", text: "Otwórz ankietę z osobistego linku z zaproszenia.", max: 160 },
  { key: "chrome.closed_invite_bad", context: "Złe zaproszenie", text: "Ten link zaproszenia jest nieprawidłowy.", max: 160 },
  { key: "chrome.closed_done", context: "Już wypełniono", text: "Ta ankieta została już wypełniona.", max: 120 },
  { key: "chrome.closed_code", context: "Kod jednorazowy zużyty", text: "Ten kod został już użyty.", max: 120 },
  { key: "chrome.fill_required", context: "Brakujące odpowiedzi", text: "Uzupełnij wymagane pytania", max: 120 },
  { key: "chrome.no_questions", context: "Błąd zapisu — brak pytań", text: "Ankieta nie ma pytań", max: 120 },
  { key: "chrome.bad_path", context: "Błąd zapisu — ścieżka", text: "Nieprawidłowa ścieżka", max: 80 },
  { key: "chrome.bad_start", context: "Błąd zapisu — początek", text: "Nieprawidłowy początek ankiety", max: 120 },
  { key: "chrome.loop_rule", context: "Błąd zapisu — pętla", text: "Reguła tworzy pętlę", max: 80 },
  { key: "chrome.unknown_page", context: "Błąd zapisu — strona", text: "Nieznana strona", max: 80 },
  { key: "chrome.not_finished", context: "Błąd zapisu — koniec", text: "Ankieta nie została ukończona", max: 120 },
  { key: "chrome.bad_step", context: "Błąd zapisu — przejście", text: "Nieprawidłowe przejście", max: 80 },
  { key: "chrome.language", context: "Etykieta przełącznika języka", text: "Język", max: 40 },
  { key: "chrome.media_start", context: "Nagranie — start", text: "Nagraj", max: 40 },
  { key: "chrome.media_stop", context: "Nagranie — stop", text: "Zatrzymaj", max: 40 },
  { key: "chrome.media_again", context: "Nagranie — ponowienie", text: "Nagraj ponownie", max: 40 },
  { key: "chrome.media_uploading", context: "Nagranie — wysyłanie", text: "Wysyłanie nagrania…", max: 60 },
  { key: "chrome.media_saved", context: "Nagranie — zapisane", text: "Nagranie zapisane", max: 60 },
  { key: "chrome.media_denied", context: "Nagranie — brak zgody", text: "Zezwól na mikrofon albo kamerę", max: 80 },
  { key: "chrome.media_unsupported", context: "Nagranie — brak obsługi", text: "Ta przeglądarka nie nagrywa", max: 80 },
  { key: "chrome.media_failed", context: "Nagranie — błąd wysyłki", text: "Nie udało się wysłać nagrania", max: 80 },
  { key: "chrome.media_too_big", context: "Nagranie — za duże", text: "Nagranie jest za duże", max: 80 },
  { key: "chrome.media_short", context: "Nagranie — za krótkie", text: "Nagranie jest za krótkie", max: 80 },
  { key: "chrome.media_missing", context: "Nagranie — brak", text: "Nagraj odpowiedź", max: 80 },
  { key: "chrome.media_limit", context: "Nagranie — limit czasu", text: "Maksymalnie {max} s", max: 40 },
  { key: "chrome.file_choose", context: "Plik — wybór", text: "Wybierz plik", max: 40 },
  { key: "chrome.file_add", context: "Plik — kolejny", text: "Dodaj kolejny", max: 40 },
  { key: "chrome.file_remove", context: "Plik — usunięcie", text: "Usuń", max: 40 },
  { key: "chrome.file_uploading", context: "Plik — wysyłanie", text: "Wysyłanie pliku…", max: 60 },
  { key: "chrome.file_failed", context: "Plik — błąd wysyłki", text: "Nie udało się wysłać pliku", max: 80 },
  { key: "chrome.file_too_big", context: "Plik — za duży", text: "Plik jest za duży", max: 80 },
  { key: "chrome.file_type", context: "Plik — złe rozszerzenie", text: "Niedozwolone rozszerzenie", max: 80 },
  { key: "chrome.file_count", context: "Plik — za dużo", text: "Za dużo plików", max: 80 },
  { key: "chrome.file_missing", context: "Plik — brak", text: "Dodaj plik", max: 80 },
  { key: "chrome.file_size_limit", context: "Plik — limit rozmiaru", text: "Maksymalnie {max} MB", max: 40 },
  { key: "chrome.file_count_limit", context: "Plik — limit liczby", text: "Liczba plików: {max}", max: 40 },
  { key: "chrome.probe_wait", context: "Pogłębianie — oczekiwanie", text: "Chwileczkę…", max: 40 },
  { key: "chrome.probe_failed", context: "Pogłębianie — błąd", text: "Nie udało się dopytać. Spróbuj ponownie.", max: 120 },
  { key: "chrome.probe_skip", context: "Pogłębianie — pominięcie", text: "Kontynuuj bez dopytania", max: 80 },
  { key: "chrome.probe_retry", context: "Pogłębianie — ponowienie", text: "Spróbuj ponownie", max: 40 },
  { key: "chrome.probe_you", context: "Pogłębianie — wypowiedź respondenta", text: "Ty", max: 40 },
  { key: "chrome.probe_agent", context: "Pogłębianie — pytanie modelu", text: "Dopytanie", max: 40 },
];

const CHROME_MAP = new Map(CHROME.map((item) => [item.key, item.text]));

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

export function chromeText(key) {
  return CHROME_MAP.get(key) || "";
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
  const source = isLanguage(input?.source) ? String(input.source).toLowerCase() : "pl";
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

export function stringCatalog(content) {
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
  for (const item of CHROME) {
    list.push({ ...item, group: "Komunikaty", kind: "chrome" });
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
      items.push({ key: entry.key, text: entry.text, max: entry.max, from: entry.kind === "chrome" ? "pl" : i18n.source });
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
  const catalog = stringCatalog(content);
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
  const catalog = stringCatalog(content);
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
  const fallback = isLanguage(source) ? String(source).toLowerCase() : codes[0] || "pl";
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
  const source = isLanguage(bundle?.source) ? bundle.source : "pl";
  const locales = (Array.isArray(bundle?.locales) ? bundle.locales : [{ code: source, name: languageName(source) }])
    .map((item) => (typeof item === "string" ? { code: item, name: languageName(item) } : item))
    .filter((item) => item?.code && isLanguage(item.code));
  if (!locales.some((item) => item.code === source)) locales.unshift({ code: source, name: languageName(source) });
  const code = locales.some((item) => item.code === locale) ? locale : source;
  const dict = bundle?.messages?.[code] || {};
  const t = (key, vars) => interpolate(dict[key] || chromeText(key), vars);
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
  const catalog = stringCatalog(content);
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
  const catalog = stringCatalog(content);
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
