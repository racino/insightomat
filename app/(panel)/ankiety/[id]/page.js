import { redirect } from "next/navigation";
import { Builder } from "@/components/Builder";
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
  return <Builder key={workspace.survey.id} survey={workspace.survey} canWrite={ctx.role !== "viewer"} aiEnabled={aiEnabled()} />;
}
