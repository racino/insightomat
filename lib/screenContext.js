import { translate } from "@/lib/locale";

const PATH_MAX = 300;
const SEARCH_MAX = 500;
const ID_RE = /^[a-f0-9]{24}$/;

const SURVEY_TABS = {
  "": "Questions",
  design: "Design",
  collect: "Collect",
  results: "Results, responses",
  "results/charts": "Results, charts",
  languages: "Languages",
  history: "History",
  logic: "Skip logic",
};

const SETTINGS_TABS = {
  account: "Account",
  usage: "Usage",
  mail: "Mail and API keys",
  branches: "Branches",
  topics: "AI topics",
  filters: "Filters",
  versioning: "Versioning",
  "test-data": "Dummy data",
};

const SURVEY_TAIL = "“This survey” and “here” refer to this data. Do not map this screen to older messages.";
const CLOSED_TAIL = "No survey is open. Do not guess a survey id from earlier messages.";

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
    campaign: hexId(params.get("campaign")),
    view: params.get("widok") === "odbiorcy" ? "odbiorcy" : "",
  };
}

function surveySentence(locale, id, details) {
  const place = details.length
    ? translate(locale, "survey {id}, {details}", { id, details: details.join(", ") })
    : translate(locale, "survey {id}", { id });
  return translate(locale, "Screen at this message: {place}. {tail}", { place, tail: translate(locale, SURVEY_TAIL) });
}

function closedSentence(locale, place) {
  return translate(locale, "Screen at this message: {place}. {tail}", { place, tail: translate(locale, CLOSED_TAIL) });
}

function collectingDetails(locale, params) {
  const tab = translate(locale, "Collect tab");
  if (params.view === "odbiorcy" && params.campaign) {
    return [tab, translate(locale, "campaign recipients view {id}", { id: params.campaign })];
  }
  if (params.view === "odbiorcy") return [tab, translate(locale, "recipients view")];
  if (params.campaign) return [tab, translate(locale, "campaign editor {id}", { id: params.campaign })];
  return [tab];
}

export function describeScreen(path, search, locale = "en") {
  const pathname = pathOf(path);
  if (!pathname) return "";
  const params = paramsOf(search);

  const survey = pathname.match(/^\/surveys\/([a-f0-9]{24})(?:\/(.*))?$/);
  if (survey) {
    const id = survey[1];
    const tabKey = SURVEY_TABS[survey[2] || ""];
    if (!tabKey) return surveySentence(locale, id, []);
    const tab = translate(locale, tabKey);
    if (survey[2] === "collect") return surveySentence(locale, id, collectingDetails(locale, params));
    return surveySentence(locale, id, [translate(locale, "{tab} tab", { tab })]);
  }

  if (pathname === "/" || pathname === "/surveys") return closedSentence(locale, translate(locale, "Home"));
  if (pathname === "/team") return closedSentence(locale, translate(locale, "Team"));
  if (pathname === "/settings") return closedSentence(locale, translate(locale, "Settings"));
  if (pathname.startsWith("/settings/")) {
    const key = SETTINGS_TABS[pathname.slice("/settings/".length)];
    const label = key ? translate(locale, key) : "";
    return closedSentence(locale, label ? translate(locale, "Settings, {tab} tab", { tab: label }) : translate(locale, "Settings"));
  }
  if (pathname === "/dashboards") return closedSentence(locale, translate(locale, "dashboard list"));
  const dashboard = pathname.match(/^\/dashboards\/([a-f0-9]{24})$/);
  if (dashboard) return closedSentence(locale, translate(locale, "dashboard {id}", { id: dashboard[1] }));
  return "";
}