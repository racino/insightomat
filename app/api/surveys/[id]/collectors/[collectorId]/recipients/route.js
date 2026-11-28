import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { isEmail } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { Collector, Recipient } from "@/models";
import mongoose from "mongoose";

export async function POST(request, { params }) {
  const { id, collectorId } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  if (!mongoose.isValidObjectId(collectorId)) return fail("Nie znaleziono zbierania", 404);
  const collector = await Collector.findOne({ _id: collectorId, surveyId: survey._id, type: "email" });
  if (!collector) return fail("To zbieranie nie wysyła zaproszeń", 404);
  const body = await readJson(request);
  const parsed = [...new Set(String(body.emails || "").split(/[\s,;]+/).map((item) => item.trim().toLowerCase()).filter(Boolean))];
  if (!parsed.length) return fail("Wklej przynajmniej jeden adres");
  if (parsed.length > 500) return fail("Jednorazowo można dodać 500 adresów");
  const valid = parsed.filter((email) => isEmail(email));
  const invalid = parsed.length - valid.length;
  const current = await Recipient.countDocuments({ collectorId: collector._id });
  if (current + valid.length > 5000) return fail("Lista odbiorców jest za długa");
  const existing = valid.length ? await Recipient.find({ collectorId: collector._id, email: { $in: valid } }).lean() : [];
  const have = new Set(existing.map((item) => item.email));
  const fresh = valid.filter((email) => !have.has(email));
  if (fresh.length) {
    await Recipient.insertMany(fresh.map((email) => ({
      collectorId: collector._id,
      surveyId: survey._id,
      teamId: ctx.teamId,
      email,
      token: randomToken(),
      status: "pending",
    })));
  }
  const skipped = have.size;
  return ok({
    message: `Dodano ${fresh.length}.${skipped ? ` Pominięto ${skipped} już zapisanych.` : ""}${invalid ? ` Pominięto ${invalid} niepoprawnych.` : ""}`,
  });
}
