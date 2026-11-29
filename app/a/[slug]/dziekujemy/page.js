import { AuthFrame } from "@/components/brand";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { publicTheme } from "@/lib/access";
import { resolveTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function ThanksPage({ params }) {
  const { slug } = await params;
  let data = null;
  try {
    data = await publicTheme(slug);
  } catch {
    data = null;
  }
  if (!data) {
    return (
      <AuthFrame title="Dziękujemy">
        <p className="text-sm text-muted">Twoja odpowiedź została zapisana.</p>
      </AuthFrame>
    );
  }
  const theme = resolveTheme(data.theme);
  return (
    <ThemedFrame theme={data.theme}>
      <SurveyLogo src={surveyLogoSrc({ hasLogo: data.hasLogo, logoFileUrl: data.logoFileUrl, logoUrl: theme.logoUrl, version: data.logoVersion })} />
      <h1 className="text-2xl font-semibold tracking-tight">{theme.thankYouTitle}</h1>
      <p className="mt-3 text-sm leading-6 opacity-80">{theme.thankYouText}</p>
    </ThemedFrame>
  );
}
