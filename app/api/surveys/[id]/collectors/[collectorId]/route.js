import mongoose from "mongoose";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { clampText } from "@/lib/text";
import { Collector, Recipient, SurveyResponse } from "@/models";

async function loadCollector(teamId, surveyId, collectorId) {
  if (!mongoose.isValidObjectId(collectorId)) return { error: fail("Nie znaleziono zbierania", 404) };
  const survey = await surveyInTeam(teamId, surveyId);
  if (!survey) return { error: fail("Nie znaleziono ankiety", 404) };
  const collector = await Collector.findOne({ _id: collectorId, surveyId: survey._id, teamId });
  if (!collector) return { error: fail("Nie znaleziono zbierania", 404) };
  return { survey, collector };
}

export async function PATCH(request, { params }) {
  const { id, collectorId } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const loaded = await loadCollector(ctx.teamId, id, collectorId);
  if (loaded.error) return loaded.error;
  const { collector } = loaded;
  const body = await readJson(request);
  if (body.name != null) {
    const name = clampText(body.name, 80);
    if (!name) return fail("Podaj nazwę");
    collector.name = name;
  }
  if (body.status != null) {
    if (!["active", "closed"].includes(body.status)) return fail("Nieprawidłowy stan");
    collector.status = body.status;
  }
  if (body.password != null) collector.password = clampText(body.password, 80);
  if ("responseLimit" in body) {
    if (body.responseLimit === "" || body.responseLimit == null) collector.responseLimit = null;
    else {
      const limit = Number(body.responseLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 1000000) return fail("Limit odpowiedzi jest nieprawidłowy");
      collector.responseLimit = limit;
    }
  }
  if ("closeAt" in body) {
    if (!body.closeAt) collector.closeAt = null;
    else {
      const date = new Date(body.closeAt);
      if (Number.isNaN(date.getTime())) return fail("Nieprawidłowa data zakończenia");
      collector.closeAt = date;
    }
  }
  if (body.emailSubject != null) collector.emailSubject = clampText(body.emailSubject, 200);
  if (body.emailBody != null) collector.emailBody = String(body.emailBody || "").slice(0, 5000);
  await collector.save();
  return ok({ ok: true });
}

export async function DELETE(_request, { params }) {
  const { id, collectorId } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const loaded = await loadCollector(ctx.teamId, id, collectorId);
  if (loaded.error) return loaded.error;
  const responses = await SurveyResponse.countDocuments({ collectorId: loaded.collector._id });
  if (responses) return fail("Nie usuniesz kolektora, który ma już odpowiedzi. Możesz go wyłączyć.");
  await Recipient.deleteMany({ collectorId: loaded.collector._id });
  await loaded.collector.deleteOne();
  return ok({ ok: true });
}
