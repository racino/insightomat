import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { BranchesPanel } from "@/components/BranchesPanel";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { branchDirectory } from "@/lib/branchDirectory";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Branches") };
}

export default async function BranchesPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t } = await translator();
  const directory = await branchDirectory(ctx.teamId);
  if (!directory) redirect("/surveys");
  return (
    <div className="space-y-6">
      <PageIntro title={t("Branches")} text={t("Store directory used in the “Choose a branch” question.")} />
      <SettingsTabs />
      <BranchesPanel canManage={ctx.role === "owner"} directory={directory} />
    </div>
  );
}