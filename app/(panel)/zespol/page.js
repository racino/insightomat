import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { TeamPanel } from "@/components/TeamPanel";
import { getSession } from "@/lib/auth";
import { teamRoster } from "@/lib/repo";

export const metadata = { title: "Zespół" };

export default async function TeamPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const roster = await teamRoster(ctx.teamId, { invites: ctx.role === "owner" });
  if (!roster) redirect("/");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageIntro title="Zespół" text="Osoby, które wspólnie tworzą ankiety i czytają wyniki." />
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
