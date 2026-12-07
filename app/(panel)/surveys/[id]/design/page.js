import { redirect } from "next/navigation";
import { ThemeEditor } from "@/components/ThemeEditor";
import { activeBranches } from "@/lib/branchDirectory";
import { listAttributeKeys } from "@/lib/contacts";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { translator } from "@/lib/locale/server";
import { loadWorkspace } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Survey design") };
}

export default async function ThemePage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  const [branches, attributeKeys] = await Promise.all([activeBranches(ctx.teamId), listAttributeKeys(ctx.teamId)]);
  return <ThemeEditor key={workspace.survey.id} survey={workspace.survey} canWrite={workspace.access === "edit"} aiEnabled={aiEnabled()} branches={branches} attributeKeys={attributeKeys} />;
}