import { guard, setActiveTeam } from "@/lib/auth";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { mailHtml, sendMail } from "@/lib/mail";
import { clampText, isEmail } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { Invite, Membership, Team, User } from "@/models";

export async function POST(request) {
  const body = await readJson(request);
  const ownerOnly = body.action !== "switch";
  const { ctx, response } = await guard(ownerOnly ? ["owner"] : undefined);
  if (response) return response;
  try {
    await connectDb();
    if (body.action === "switch") {
      const teamId = String(body.teamId || "");
      if (!ctx.teams.some((team) => team.id === teamId)) return fail("Nie należysz do tego zespołu", 403);
      await setActiveTeam(ctx.sessionId, teamId);
      return ok({ ok: true });
    }
    if (body.action === "rename") {
      const name = clampText(body.name, 80);
      if (name.length < 2) return fail("Podaj nazwę zespołu");
      await Team.updateOne({ _id: ctx.teamId }, { name });
      return ok({ message: "Zapisano nazwę" });
    }
    if (body.action === "invite") {
      const email = String(body.email || "").trim().toLowerCase();
      const role = body.role === "viewer" ? "viewer" : body.role === "editor" ? "editor" : "";
      if (!isEmail(email)) return fail("Podaj poprawny e-mail");
      if (!role) return fail("Wybierz rolę");
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        const membership = await Membership.findOne({ userId: existingUser._id, teamId: ctx.teamId });
        if (membership) return fail("Ta osoba jest już w zespole");
      }
      await Invite.deleteMany({ teamId: ctx.teamId, email, status: "pending" });
      const token = randomToken();
      await Invite.create({
        teamId: ctx.teamId,
        email,
        role,
        token,
        status: "pending",
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      });
      const link = `${appUrl()}/zaproszenie/${token}`;
      const team = await Team.findById(ctx.teamId).lean();
      let warning = "";
      try {
        const text = `Zostałeś zaproszony do zespołu „${team?.name || "Ankiety AI"}” jako ${role === "editor" ? "edytor" : "obserwator"}.\n\n${link}`;
        await sendMail({
          teamId: ctx.teamId,
          to: email,
          subject: "Zaproszenie do zespołu w Ankiety AI",
          text,
          html: mailHtml({
            title: "Ankiety AI",
            paragraphs: [`Zostałeś zaproszony do zespołu „${team?.name || "Ankiety AI"}”.`],
            link,
            linkLabel: "Przyjmij zaproszenie",
          }),
        });
      } catch (error) {
        warning = String(error?.message || "").includes("Poczta nie jest skonfigurowana")
          ? "Poczta nie jest skonfigurowana. Skopiuj link zaproszenia."
          : "Nie udało się wysłać zaproszenia. Skopiuj link.";
      }
      return ok({ link, warning, message: warning ? "" : "Wysłano zaproszenie." });
    }
    if (body.action === "role") {
      const role = body.role === "viewer" ? "viewer" : body.role === "editor" ? "editor" : "";
      if (!role) return fail("Wybierz rolę");
      const membership = await Membership.findOne({ userId: body.userId, teamId: ctx.teamId });
      if (!membership || membership.role === "owner") return fail("Tej roli nie można zmienić");
      membership.role = role;
      await membership.save();
      return ok({ message: "Zmieniono rolę" });
    }
    if (body.action === "remove") {
      if (String(body.userId) === ctx.user.id) return fail("Właściciel zostaje w zespole");
      const membership = await Membership.findOne({ userId: body.userId, teamId: ctx.teamId });
      if (!membership || membership.role === "owner") return fail("Tej osoby nie można usunąć");
      await membership.deleteOne();
      return ok({ message: "Usunięto osobę" });
    }
    if (body.action === "revoke") {
      await Invite.updateOne({ _id: body.inviteId, teamId: ctx.teamId, status: "pending" }, { status: "revoked" });
      return ok({ message: "Cofnięto zaproszenie" });
    }
    return fail("Nieznane polecenie");
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zapisać zmian w zespole", 500);
  }
}
