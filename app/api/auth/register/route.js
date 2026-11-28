import { createSession, hashPassword } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { clampText, isEmail } from "@/lib/text";
import { Invite, Membership, Team, User } from "@/models";

export async function POST(request) {
  try {
    const body = await readJson(request);
    const name = clampText(body.name, 80);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const teamName = clampText(body.teamName, 80) || `Zespół ${name}`.slice(0, 80);
    if (name.length < 2) return fail("Podaj imię");
    if (!isEmail(email)) return fail("Podaj poprawny e-mail");
    if (password.length < 8) return fail("Hasło musi mieć co najmniej 8 znaków");
    await connectDb();
    let invite = null;
    if (body.inviteToken) {
      invite = await Invite.findOne({ token: String(body.inviteToken), status: "pending", expiresAt: { $gt: new Date() } });
      if (!invite) return fail("Zaproszenie wygasło");
      if (invite.email !== email) return fail("Załóż konto na adres z zaproszenia");
    }
    if (await User.exists({ email })) return fail("Ten e-mail jest już zajęty", 409);
    const user = await User.create({ name, email, passwordHash: await hashPassword(password) });
    const team = await Team.create({ name: teamName, ownerId: user._id });
    await Membership.create({ userId: user._id, teamId: team._id, role: "owner" });
    let activeTeam = team._id;
    if (invite) {
      await Membership.create({ userId: user._id, teamId: invite.teamId, role: invite.role });
      invite.status = "accepted";
      await invite.save();
      activeTeam = invite.teamId;
    }
    await createSession(user._id, activeTeam);
    return ok({ ok: true });
  } catch (error) {
    if (error?.code === 11000) return fail("Ten e-mail jest już zajęty", 409);
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się założyć konta", 500);
  }
}
