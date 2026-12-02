const PATH_MAX = 300;
const SEARCH_MAX = 500;
const ID_RE = /^[a-f0-9]{24}$/;

const SURVEY_TABS = {
  "": "Pytania",
  wyglad: "Wygląd",
  zbieranie: "Zbieranie",
  wyniki: "Analiza, wypełnienia",
  "wyniki/wykresy": "Analiza, wykresy",
  jezyki: "Języki",
  historia: "Historia",
  przejscia: "Reguły przejścia",
};

const SETTINGS_TABS = {
  zuzycie: "Zużycie",
  poczta: "Poczta i klucze",
  oddzialy: "Oddziały firmy",
  tematy: "Tematy AI",
  filtry: "Filtry",
  wersjonowanie: "Wersjonowanie",
  "dane-testowe": "Dummy data",
};

const SURVEY_TAIL = "„Ta ankieta” i „tutaj” oznaczają te dane. Nie przenoś tego ekranu na starsze wiadomości.";
const CLOSED_TAIL = "Nie ma otwartej ankiety. Nie zgaduj identyfikatora ankiety z wcześniejszych wiadomości.";

function clip(value, max) {
  if (typeof value !== "string") return "";
  return value.slice(0, max);
}

function hexId(value) {
  const id = String(value || "").trim().toLowerCase();
  return ID_RE.test(id) ? id : "";
}

function pathOf(raw) {
  let value = clip(raw, PATH_MAX).trim();
  if (!value.startsWith("/") || value.startsWith("//")) return "";
  const cut = value.search(/[?#]/);
  if (cut >= 0) value = value.slice(0, cut);
  if (value.length > 1) value = value.replace(/\/+$/, "");
  value = value.toLowerCase();
  if (!/^\/[a-z0-9/_-]*$/.test(value)) return "";
  return value;
}

function paramsOf(raw) {
  const value = clip(raw, SEARCH_MAX).trim().replace(/^\?/, "");
  const params = new URLSearchParams(value);
  return {
    campaign: hexId(params.get("kampania")),
    view: params.get("widok") === "odbiorcy" ? "odbiorcy" : "",
  };
}

function surveySentence(id, details) {
  const place = details.length ? `ankieta ${id}, ${details.join(", ")}` : `ankieta ${id}`;
  return `Ekran w momencie tej wiadomości: ${place}. ${SURVEY_TAIL}`;
}

function closedSentence(place) {
  return `Ekran w momencie tej wiadomości: ${place}. ${CLOSED_TAIL}`;
}

function collectingDetails(params) {
  if (params.view === "odbiorcy" && params.campaign) return [`zakładka Zbieranie`, `widok odbiorców kampanii ${params.campaign}`];
  if (params.view === "odbiorcy") return ["zakładka Zbieranie", "widok odbiorców"];
  if (params.campaign) return ["zakładka Zbieranie", `edycja kampanii ${params.campaign}`];
  return ["zakładka Zbieranie"];
}

export function describeScreen(path, search) {
  const pathname = pathOf(path);
  if (!pathname) return "";
  const params = paramsOf(search);

  const survey = pathname.match(/^\/ankiety\/([a-f0-9]{24})(?:\/(.*))?$/);
  if (survey) {
    const id = survey[1];
    const tab = SURVEY_TABS[survey[2] || ""];
    if (!tab) return surveySentence(id, []);
    if (tab === "Zbieranie") return surveySentence(id, collectingDetails(params));
    return surveySentence(id, [`zakładka ${tab}`]);
  }

  if (pathname === "/" || pathname === "/ankiety") return closedSentence("Pulpit");
  if (pathname === "/zespol") return closedSentence("Zespół");
  if (pathname === "/ustawienia") return closedSentence("Ustawienia");
  if (pathname.startsWith("/ustawienia/")) {
    const label = SETTINGS_TABS[pathname.slice("/ustawienia/".length)];
    return closedSentence(label ? `Ustawienia, zakładka ${label}` : "Ustawienia");
  }
  if (pathname === "/dashboardy") return closedSentence("lista dashboardów");
  const dashboard = pathname.match(/^\/dashboardy\/([a-f0-9]{24})$/);
  if (dashboard) return closedSentence(`dashboard ${dashboard[1]}`);
  return "";
}
