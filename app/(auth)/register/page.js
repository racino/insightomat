import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthLanguageSwitch } from "@/components/AuthLanguageSwitch";
import { AuthFrame } from "@/components/brand";
import { getSession } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { translator } from "@/lib/locale/server";
import { Invite, Team } from "@/models";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Registration") };
}

export default async function RegisterPage({ searchParams }) {
  const params = await searchParams;
  const { t } = await translator();
  const inviteToken = typeof params.invite === "string" ? params.invite : "";
  let ctx = null;
  try {
    ctx = await getSession();
  } catch {
    ctx = null;
  }
  if (ctx) redirect(inviteToken ? `/invite/${inviteToken}` : "/surveys");
  let email = "";
  let invitedTeam = "";
  if (inviteToken) {
    try {
      await connectDb();
      const invite = await Invite.findOne({ token: inviteToken, status: "pending", expiresAt: { $gt: new Date() } }).lean();
      if (invite) {
        const team = await Team.findById(invite.teamId).lean();
        if (team) {
          email = invite.email;
          invitedTeam = team.name;
        }
      }
    } catch {
      email = "";
      invitedTeam = "";
    }
  }
  return (
    <AuthFrame title={t("Create account")}>
      <AuthLanguageSwitch />
      <AuthForm mode="register" inviteToken={email ? inviteToken : ""} email={email} teamName={invitedTeam} />
    </AuthFrame>
  );
}
