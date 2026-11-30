import { redirect } from "next/navigation";
import { ThemeEditor } from "@/components/ThemeEditor";
import { activeBranches } from "@/lib/branchDirectory";
import { listAttributeKeys } from "@/lib/contacts";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { loadWorkspace } from "@/lib/repo";

export const metadata = { title: "Wygląd ankiety" };

export default async function ThemePage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  const [branches, attributeKeys] = await Promise.all([activeBranches(ctx.teamId), listAttributeKeys(ctx.teamId)]);
  return <ThemeEditor key={workspace.survey.id} survey={workspace.survey} canWrite={workspace.access === "edit"} aiEnabled={aiEnabled()} branches={branches} attributeKeys={attributeKeys} />;
}
