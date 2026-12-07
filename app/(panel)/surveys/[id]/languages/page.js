import { redirect } from "next/navigation";
import { LanguagesPanel } from "@/components/LanguagesPanel";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { translator } from "@/lib/locale/server";
import { loadWorkspace } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Survey languages") };
}

export default async function LanguagesPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  return <LanguagesPanel surveyId={id} canWrite={workspace.access === "edit"} aiEnabled={aiEnabled()} />;
}