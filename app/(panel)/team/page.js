import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { TeamPanel } from "@/components/TeamPanel";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { teamRoster } from "@/lib/repo";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Team") };
}

export default async function TeamPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t } = await translator();
  const roster = await teamRoster(ctx.teamId, { invites: ctx.role === "owner" });
  if (!roster) redirect("/surveys");
  return (
    <div className="space-y-6">
      <PageIntro title={t("Team")} text={t("Team people who build surveys and read results together.")} />
      <TeamPanel
        team={roster.team}
        members={roster.members}
        invites={roster.invites}
        canManage={ctx.role === "owner"}
        currentUserId={ctx.user.id}
      />
    </div>
  );
}