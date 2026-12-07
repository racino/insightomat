import Link from "next/link";
import { AcceptInvite } from "@/components/TeamPanel";
import { AuthFrame } from "@/components/brand";
import { getSession } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { roleLabel } from "@/lib/labels";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/lib/styles";
import { Invite, Team } from "@/models";

export const metadata = { title: "Zaproszenie" };

export default async function InvitePage({ params }) {
  const { token } = await params;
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
      <AuthFrame title="Zaproszenie wygasło">
        <p className="text-sm text-muted">Poproś właściciela zespołu o nowy link.</p>
      </AuthFrame>
    );
  }
  const next = `/zaproszenie/${token}`;
  return (
    <AuthFrame title={`Zaproszenie do ${team.name}`}>
      <p className="text-sm leading-6 text-muted">
        Dołączysz jako {roleLabel(invite.role).toLowerCase()} na adres {invite.email}.
      </p>
      <div className="mt-5">
        {ctx?.user.email === invite.email ? (
          <AcceptInvite token={token} />
        ) : ctx ? (
          <p className="text-sm text-muted">Jesteś zalogowany jako {ctx.user.email}. Wyloguj się i otwórz zaproszenie na właściwe konto.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClass()} href={`/logowanie?next=${encodeURIComponent(next)}`}><Icon name="login" />Mam konto</Link>
            <Link className={buttonClass("secondary")} href={`/rejestracja?invite=${token}`}><Icon name="user-plus" />Zakładam konto</Link>
          </div>
        )}
      </div>
    </AuthFrame>
  );
}
