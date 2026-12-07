import { redirect } from "next/navigation";
import { Builder } from "@/components/Builder";
import { activeBranches } from "@/lib/branchDirectory";
import { teamTopicLists } from "@/lib/topicLists";
import { listAttributeKeys } from "@/lib/contacts";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { loadWorkspace } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Survey editing") };
}

export default async function EditPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  const canWrite = workspace.access === "edit";
  const [branches, attributeKeys, topicLists] = await Promise.all([
    activeBranches(ctx.teamId),
    listAttributeKeys(ctx.teamId),
    teamTopicLists(ctx.teamId),
  ]);
  return <Builder key={workspace.survey.id} survey={workspace.survey} canWrite={canWrite} branches={branches} attributeKeys={attributeKeys} topicLists={topicLists} />;
}