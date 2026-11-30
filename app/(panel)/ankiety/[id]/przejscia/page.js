import { redirect } from "next/navigation";
import { TransitionMap } from "@/components/TransitionMap";
import { getSession } from "@/lib/auth";
import { loadWorkspace } from "@/lib/repo";

export const metadata = { title: "Reguły przejścia" };

export default async function TransitionsPage({ params }) {
  const { id } = await params;
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  return <TransitionMap survey={workspace.survey} />;
}
