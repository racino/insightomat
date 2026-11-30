import { redirect } from "next/navigation";
import { LanguagesPanel } from "@/components/LanguagesPanel";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { loadWorkspace } from "@/lib/repo";

export const metadata = { title: "Języki ankiety" };

export default async function LanguagesPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  return <LanguagesPanel surveyId={id} canWrite={workspace.access === "edit"} aiEnabled={aiEnabled()} />;
}
