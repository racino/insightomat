import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { BranchesPanel } from "@/components/BranchesPanel";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { branchDirectory } from "@/lib/branchDirectory";

export const metadata = { title: "Oddziały firmy" };

export default async function BranchesPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const directory = await branchDirectory(ctx.teamId);
  if (!directory) redirect("/");
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageIntro title="Oddziały firmy" text="Katalog sklepów używany w pytaniu „Wybierz oddział”." />
      <SettingsTabs />
      <BranchesPanel canManage={ctx.role === "owner"} directory={directory} />
    </div>
  );
}
