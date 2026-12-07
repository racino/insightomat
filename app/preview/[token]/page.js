import { AuthFrame } from "@/components/brand";
import { SurveyRunner } from "@/components/SurveyRunner";
import { activeBranches } from "@/lib/branchDirectory";
import { surveyUsesBranches } from "@/lib/branchList";
import { resolvePreview } from "@/lib/revisions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Podgląd ankiety",
  robots: { index: false, follow: false },
};

export default async function PreviewPage({ params }) {
  const { token } = await params;
  let preview = null;
  try {
    preview = await resolvePreview(token);
  } catch {
    preview = null;
  }
  if (!preview) {
    return (
      <AuthFrame title="Nie znaleziono podglądu">
        <p className="text-sm text-muted">Ten link nie prowadzi do wersji ankiety.</p>
      </AuthFrame>
    );
  }
  const branches = preview.teamId && surveyUsesBranches(preview.survey) ? await activeBranches(preview.teamId) : [];
  return (
    <div>
      <div className="sticky top-0 z-10 border-b border-line bg-card px-4 py-2 text-center text-sm">
        <span className="font-medium">{preview.label}</span>
        {preview.detail ? <span className="text-muted"> — {preview.detail}</span> : null}
        <span className="text-muted">. Odpowiedzi nie są zapisywane.</span>
      </div>
      <SurveyRunner survey={preview.survey} mode="preview" previewToken={token} branches={branches} />
    </div>
  );
}
