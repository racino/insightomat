import { redirect } from "next/navigation";
import { Builder } from "@/components/Builder";
import { activeBranches } from "@/lib/branchDirectory";
import { teamTopicLists } from "@/lib/topicLists";
import { listAttributeKeys } from "@/lib/contacts";
import { getSession } from "@/lib/auth";
import { loadWorkspace } from "@/lib/repo";

export const metadata = { title: "Edycja ankiety" };

export default async function EditPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx.teamId, id, ctx.role !== "viewer");
  if (!workspace) return null;
  const canWrite = ctx.role !== "viewer";
  const [branches, attributeKeys, topicLists] = await Promise.all([
    activeBranches(ctx.teamId),
    listAttributeKeys(ctx.teamId),
    teamTopicLists(ctx.teamId),
  ]);
  return <Builder key={workspace.survey.id} survey={workspace.survey} canWrite={canWrite} branches={branches} attributeKeys={attributeKeys} topicLists={topicLists} />;
}
