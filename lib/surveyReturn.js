const RETURN_LIMIT = 80;
const HREF_LIMIT = 16000;

function storage() {
  try {
    if (typeof localStorage === "undefined" || !localStorage) return null;
    const probe = localStorage.getItem;
    if (typeof probe !== "function") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function key(teamId) {
  return `ankiety-return:${teamId}`;
}

export function surveySection(pathname, id) {
  if (!id || typeof pathname !== "string") return null;
  const prefix = `/ankiety/${id}`;
  if (pathname === prefix) return "";
  if (!pathname.startsWith(`${prefix}/`)) return null;
  const section = pathname.slice(prefix.length).replace(/\/+$/, "");
  return section.startsWith("/") ? section : null;
}

export function switchSurveyHref(pathname, fromId, toId) {
  const section = surveySection(pathname, fromId);
  return `/ankiety/${toId}${section || ""}`;
}

export function surveyLocation(surveyId, pathname, search) {
  const section = surveySection(pathname, surveyId);
  if (section === null) return "";
  const path = storedSurveyHref(`/ankiety/${surveyId}${section}`);
  if (!path) return "";
  const query = String(search || "").replace(/^\?/, "").trim();
  if (!query) return path;
  return storedSurveyHref(`${path}?${query}`) || path;
}

export function storedSurveyHref(value) {
  if (typeof value !== "string" || !value || value.length > HREF_LIMIT) return "";
  const raw = value.split("#")[0];
  if (/[\\]|%2e%2e|\.\./i.test(raw.split("?")[0])) return "";
  let url;
  try {
    url = new URL(raw, "http://local");
  } catch {
    return "";
  }
  if (url.origin !== "http://local") return "";
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "ankiety" || parts.length < 2) return "";
  if (parts.some((part) => part === "." || part === "..")) return "";
  let id = "";
  const rest = [];
  for (let index = 1; index < parts.length; index += 1) {
    let decoded = "";
    try {
      decoded = decodeURIComponent(parts[index]);
    } catch {
      return "";
    }
    if (!/^[A-Za-z0-9_-]+$/.test(decoded)) return "";
    if (index === 1) id = decoded;
    else rest.push(decoded);
  }
  const path = `/ankiety/${id}${rest.length ? `/${rest.join("/")}` : ""}`;
  const query = url.search && url.search !== "?" ? url.search : "";
  if (query && !/^\?[A-Za-z0-9_=&%+.,:-]*$/.test(query)) return "";
  return `${path}${query}`;
}

function emptyReturn() {
  return { href: "", sections: {} };
}

function belongsToSurvey(href, surveyId) {
  return href === `/ankiety/${surveyId}` || href.startsWith(`/ankiety/${surveyId}/`) || href.startsWith(`/ankiety/${surveyId}?`);
}

export function readSurveyReturn(teamId) {
  const box = storage();
  if (!teamId || !box) return emptyReturn();
  try {
    const raw = JSON.parse(box.getItem(key(teamId)) || "null");
    const href = storedSurveyHref(raw?.href);
    const sections = {};
    if (raw?.sections && typeof raw.sections === "object") {
      for (const [id, value] of Object.entries(raw.sections)) {
        const next = storedSurveyHref(value);
        if (next && belongsToSurvey(next, id)) sections[id] = next;
      }
    }
    return { href, sections };
  } catch {
    return emptyReturn();
  }
}

export function writeSurveyReturn(teamId, surveyId, pathname, search) {
  const box = storage();
  if (!teamId || !surveyId || !box) return;
  const href = surveyLocation(surveyId, pathname, search);
  if (!href || !belongsToSurvey(href, surveyId)) return;
  try {
    const current = readSurveyReturn(teamId);
    const entries = Object.entries(current.sections).filter(([id]) => id !== surveyId);
    const kept = entries.length >= RETURN_LIMIT ? entries.slice(entries.length - RETURN_LIMIT + 1) : entries;
    const sections = Object.fromEntries(kept);
    sections[surveyId] = href;
    box.setItem(key(teamId), JSON.stringify({ href, sections }));
    if (typeof window !== "undefined") window.dispatchEvent(new Event("ankiety-return"));
  } catch {
    // Prywatny tryb albo pełny magazyn nie powinien przerywać nawigacji.
  }
}
