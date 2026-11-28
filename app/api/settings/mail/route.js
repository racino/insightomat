import { guard } from "@/lib/auth";
import { resendConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { MAIL_MISSING, mailHtml, mailPublic, normalizeSmtp, sendMail } from "@/lib/mail";
import { Team } from "@/models";

async function ownerContext() {
  const { ctx, response } = await guard(["owner"]);
  if (response) return { response };
  await connectDb();
  const team = await Team.findById(ctx.teamId).select("+smtp.passEnc");
  if (!team) return { response: fail("Nie znaleziono zespołu", 404) };
  return { ctx, team };
}

function publicPayload(team, message) {
  return { message, mail: mailPublic(team), resendReady: resendConfigured() };
}

export async function GET() {
  const { team, response } = await ownerContext();
  if (response) return response;
  return ok(publicPayload(team));
}

export async function PUT(request) {
  const { team, response } = await ownerContext();
  if (response) return response;
  try {
    const parsed = normalizeSmtp(await readJson(request), team.smtp);
    if (parsed.error) return fail(parsed.error);
    team.set("smtp", parsed.smtp);
    await team.save();
    return ok(publicPayload(team, "Zapisano SMTP"));
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zapisać poczty", 500);
  }
}

export async function DELETE() {
  const { team, response } = await ownerContext();
  if (response) return response;
  try {
    await Team.updateOne({ _id: team._id }, { $unset: { smtp: 1 } });
    const fresh = await Team.findById(team._id).select("+smtp.passEnc").lean();
    const message = resendConfigured()
      ? "Własny SMTP usunięty. Wysyłka wraca do Resend."
      : "Własny SMTP usunięty.";
    return ok(publicPayload(fresh, message));
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się usunąć SMTP", 500);
  }
}

export async function POST() {
  const { ctx, team, response } = await ownerContext();
  if (response) return response;
  try {
    await sendMail({
      teamId: ctx.teamId,
      to: ctx.user.email,
      subject: "Test poczty w Ankiety AI",
      text: "To jest wiadomość testowa. Poczta zespołu działa.",
      html: mailHtml({
        title: "Ankiety AI",
        paragraphs: ["To jest wiadomość testowa. Poczta zespołu działa."],
      }),
    });
    return ok(publicPayload(team, `Wysłano test na ${ctx.user.email}`));
  } catch (error) {
    const message = String(error?.message || "");
    if (message.includes(MAIL_MISSING) || message.includes("AUTH_SECRET") || message.includes("hasła SMTP")) {
      return fail(message);
    }
    return fail(message.slice(0, 300) || "Nie udało się wysłać wiadomości testowej");
  }
}
