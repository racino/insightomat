import { cookies } from "next/headers";
import { AuthFrame } from "@/components/brand";
import { ClosedSurvey, PasswordGate } from "@/components/PublicSurvey";
import { SurveyRunner } from "@/components/SurveyRunner";
import { getPublicState } from "@/lib/access";
import { captureQueryParams } from "@/lib/params";
import { unlockCookieName } from "@/lib/unlock";

export const dynamic = "force-dynamic";

export default async function PublicSurveyPage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const recipient = Array.isArray(query.r) ? query.r[0] : query.r || "";
  const queryParams = captureQueryParams(query);
  const jar = await cookies();
  let state;
  try {
    state = await getPublicState(slug, {
      recipientToken: recipient,
      unlockToken: jar.get(unlockCookieName(slug))?.value || "",
    });
  } catch (error) {
    const message = error?.message || "";
    return (
      <AuthFrame title="Ankieta chwilowo niedostępna">
        <p className="text-sm text-muted">{message.includes("MONGODB_URI") ? message : "Nie udało się otworzyć ankiety."}</p>
      </AuthFrame>
    );
  }
  if (state.state === "missing") {
    return (
      <AuthFrame title="Nie znaleziono ankiety">
        <p className="text-sm text-muted">Ten link nie prowadzi do aktywnego zbierania.</p>
      </AuthFrame>
    );
  }
  if (state.state === "closed") {
    return <ClosedSurvey theme={state.theme} title={state.title} reason={state.reason} hasLogo={state.hasLogo} logoFileUrl={state.logoFileUrl} logoVersion={state.logoVersion} />;
  }
  if (state.state === "password") {
    return <PasswordGate slug={slug} theme={state.theme} title={state.title} hasLogo={state.hasLogo} logoFileUrl={state.logoFileUrl} logoVersion={state.logoVersion} />;
  }
  return <SurveyRunner survey={state.survey} mode="live" slug={slug} recipientToken={state.recipientToken} queryParams={queryParams} />;
}
