export function surveyLogoSrc({ hasLogo = false, logoUrl = "", surveyId = "", slug = "", version = 0, prefer = "public", logoToken = "" } = {}) {
  if (hasLogo) {
    const query = version ? `?v=${encodeURIComponent(version)}` : "";
    if (logoToken) return `/api/podglad/${encodeURIComponent(logoToken)}/logo${query}`;
    if (prefer === "editor" && surveyId) return `/api/surveys/${surveyId}/logo${query}`;
    if (slug) return `/api/public/${slug}/logo${query}`;
    if (surveyId) return `/api/surveys/${surveyId}/logo${query}`;
  }
  return logoUrl || "";
}

export function SurveyLogo({ src }) {
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="mb-5 max-h-16 max-w-full object-contain object-left" />
  );
}
