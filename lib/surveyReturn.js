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
