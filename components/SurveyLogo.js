export function surveyLogoSrc({ hasLogo = false, logoFileUrl = "", logoUrl = "", version = 0 } = {}) {
  if (hasLogo && logoFileUrl) {
    const query = version ? `?v=${encodeURIComponent(version)}` : "";
    return `${logoFileUrl}${query}`;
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
