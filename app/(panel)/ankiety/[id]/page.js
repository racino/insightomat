import { redirect } from "next/navigation";
import { Builder } from "@/components/Builder";
import { activeBranches } from "@/lib/branchDirectory";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { loadWorkspace } from "@/lib/repo";

export const metadata = { title: "Edycja ankiety" };

export default async function EditPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx.teamId, id, ctx.role !== "viewer");
  if (!workspace) return null;
  const canWrite = ctx.role !== "viewer";
  const branches = await activeBranches(ctx.teamId);
  return <Builder key={workspace.survey.id} survey={workspace.survey} canWrite={canWrite} aiEnabled={aiEnabled()} branches={branches} />;
}
