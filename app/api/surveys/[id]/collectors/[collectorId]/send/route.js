import mongoose from "mongoose";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { appUrl, mailConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http";
import { defaultEmailBody, defaultEmailSubject, fillTemplate, MAIL_MISSING, mailHtml, sendMail } from "@/lib/mail";
import { surveyInTeam } from "@/lib/repo";
import { Collector, Recipient, Team } from "@/models";

export async function POST(_request, { params }) {
  const { id, collectorId } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  await connectDb();
  const team = await Team.findById(ctx.teamId).select("smtp").lean();
  if (!mailConfigured(team)) return fail(MAIL_MISSING);
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  if (!mongoose.isValidObjectId(collectorId)) return fail("Nie znaleziono zbierania", 404);
  const collector = await Collector.findOne({ _id: collectorId, surveyId: survey._id, type: "email" });
  if (!collector) return fail("To zbieranie nie wysyła zaproszeń", 404);
  const pending = await Recipient.find({ collectorId: collector._id, status: "pending" }).limit(200);
  if (!pending.length) return fail("Nie ma oczekujących wysyłek");
  const sent = [];
  const failed = [];
  for (const recipient of pending) {
    const link = `${appUrl()}/a/${collector.slug}?r=${recipient.token}`;
    const values = { ankieta: survey.title, link };
    const text = fillTemplate(collector.emailBody || defaultEmailBody(), values);
    const subject = fillTemplate(collector.emailSubject || defaultEmailSubject(), values) || survey.title;
    try {
      await sendMail({
        teamId: ctx.teamId,
        to: recipient.email,
        subject,
        text,
        html: mailHtml({
          title: survey.title,
          paragraphs: text.split(/\n+/).map((line) => line.trim()).filter(Boolean),
          link,
          linkLabel: "Wypełnij ankietę",
        }),
      });
      recipient.status = "sent";
      recipient.sentAt = new Date();
      await recipient.save();
      sent.push(recipient.email);
    } catch {
      failed.push({ email: recipient.email, error: "Nie udało się wysłać wiadomości" });
    }
  }
  const remaining = await Recipient.countDocuments({ collectorId: collector._id, status: "pending" });
  return ok({ sent: sent.length, failed, remaining });
}
