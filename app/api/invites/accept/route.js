import { guard, setActiveTeam } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { Invite, Membership } from "@/models";

export async function POST(request) {
  const { ctx, response } = await guard();
  if (response) return response;
  const body = await readJson(request);
  await connectDb();
  const invite = await Invite.findOne({ token: String(body.token || ""), status: "pending", expiresAt: { $gt: new Date() } });
  if (!invite) return fail("Zaproszenie wygasło", 404);
  if (invite.email !== ctx.user.email) return fail("To zaproszenie jest dla innego adresu e-mail", 403);
  const existing = await Membership.findOne({ userId: ctx.user.id, teamId: invite.teamId });
  if (!existing) await Membership.create({ userId: ctx.user.id, teamId: invite.teamId, role: invite.role });
  invite.status = "accepted";
  await invite.save();
  await setActiveTeam(ctx.sessionId, invite.teamId);
  return ok({ ok: true });
}
