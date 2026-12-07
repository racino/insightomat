import Link from "next/link";
import { AcceptInvite } from "@/components/TeamPanel";
import { AuthFrame } from "@/components/brand";
import { getSession } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { roleLabel } from "@/lib/labels";
import { translator } from "@/lib/locale/server";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/lib/styles";
import { Invite, Team } from "@/models";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Invitation to team") };
}

export default async function InvitePage({ params }) {
  const { token } = await params;
  const { t, locale } = await translator();
  let invite = null;
  let team = null;
  let ctx = null;
  try {
    await connectDb();
    invite = await Invite.findOne({ token, status: "pending", expiresAt: { $gt: new Date() } }).lean();
    if (invite) team = await Team.findById(invite.teamId).lean();
    ctx = await getSession();
  } catch {
    invite = null;
  }
  if (!invite || !team) {
    return (
      <AuthFrame title={t("Invitation expired")}>
        <p className="text-sm text-muted">{t("Request a new link from the team owner.")}</p>
      </AuthFrame>
    );
  }
  const next = `/invite/${token}`;
  return (
    <AuthFrame title={t("Invitation to {team}", { team: team.name })}>
      <p className="text-sm leading-6 text-muted">
        {t("Join as {role} at {email}.", { role: roleLabel(invite.role, locale).toLowerCase(), email: invite.email })}
      </p>
      <div className="mt-5">
        {ctx?.user.email === invite.email ? (
          <AcceptInvite token={token} />
        ) : ctx ? (
          <p className="text-sm text-muted">{t("You are logged in as {email}. Log out and open the invitation with the right account.", { email: ctx.user.email })}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClass()} href={`/login?next=${encodeURIComponent(next)}`}><Icon name="login" />{t("I have an account")}</Link>
            <Link className={buttonClass("secondary")} href={`/register?invite=${token}`}><Icon name="user-plus" />{t("I need an account")}</Link>
          </div>
        )}
      </div>
    </AuthFrame>
  );
}