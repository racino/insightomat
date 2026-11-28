import { redirect } from "next/navigation";
import { CollectorsPanel } from "@/components/CollectorsPanel";
import { getSession } from "@/lib/auth";
import { mailConfigured } from "@/lib/config";
import { statusLabel } from "@/lib/labels";
import { loadWorkspace } from "@/lib/repo";
import { noticeClass } from "@/lib/styles";

export const metadata = { title: "Zbieranie odpowiedzi" };

export default async function CollectPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const canWrite = ctx.role !== "viewer";
  const workspace = await loadWorkspace(ctx.teamId, id, canWrite);
  if (!workspace) return null;
  return (
    <div className="space-y-4">
      {workspace.survey.status !== "open" ? (
        <p className={noticeClass("info")}>
          Ankieta ma status {statusLabel(workspace.survey.status)}. Odbiorcy zobaczą ją, gdy ustawisz status Otwarta.
        </p>
      ) : null}
      <CollectorsPanel surveyId={id} collectors={workspace.collectors} canWrite={canWrite} mailReady={mailConfigured()} />
    </div>
  );
}
