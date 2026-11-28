import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { TeamPanel } from "@/components/TeamPanel";
import { getSession } from "@/lib/auth";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { Invite, Membership, Team, User } from "@/models";

export const metadata = { title: "Zespół" };

export default async function TeamPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  await connectDb();
  const team = await Team.findById(ctx.teamId).lean();
  const memberships = await Membership.find({ teamId: ctx.teamId }).lean();
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).select("name email").lean();
  const people = new Map(users.map((user) => [String(user._id), user]));
  if (!team) redirect("/");
  const members = memberships
    .map((item) => ({
      id: String(item.userId),
      name: people.get(String(item.userId))?.name || "Osoba",
      email: people.get(String(item.userId))?.email || "",
      role: item.role,
    }))
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));
  const invites = ctx.role === "owner"
    ? (await Invite.find({ teamId: ctx.teamId, status: "pending", expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean()).map((invite) => ({
        id: String(invite._id),
        email: invite.email,
        role: invite.role,
        url: `${appUrl()}/zaproszenie/${invite.token}`,
      }))
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageIntro title="Zespół" text="Osoby, które wspólnie tworzą ankiety i czytają wyniki." />
      <TeamPanel
        team={{ id: String(team._id), name: team.name }}
        members={members}
        invites={invites}
        canManage={ctx.role === "owner"}
        currentUserId={ctx.user.id}
      />
    </div>
  );
}
