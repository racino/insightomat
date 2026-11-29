import { redirect } from "next/navigation";
import { ThemeEditor } from "@/components/ThemeEditor";
import { activeBranches } from "@/lib/branchDirectory";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { loadWorkspace } from "@/lib/repo";

export const metadata = { title: "Wygląd ankiety" };

export default async function ThemePage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx.teamId, id, ctx.role !== "viewer");
  if (!workspace) return null;
  const branches = await activeBranches(ctx.teamId);
  return <ThemeEditor key={workspace.survey.id} survey={workspace.survey} canWrite={ctx.role !== "viewer"} aiEnabled={aiEnabled()} branches={branches} />;
}
