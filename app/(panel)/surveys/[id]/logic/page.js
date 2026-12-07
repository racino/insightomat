import { redirect } from "next/navigation";
import { TransitionMap } from "@/components/TransitionMap";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { loadWorkspace } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Logic") };
}

export default async function TransitionsPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  return <TransitionMap survey={workspace.survey} />;
}