import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { COLLECTOR_LABELS } from "@/lib/labels";
import { defaultEmailBody, defaultEmailSubject } from "@/lib/mail";
import { freshSlug, surveyInTeam } from "@/lib/repo";
import { Collector } from "@/models";

export async function POST(request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const body = await readJson(request);
  if (!["link", "email", "embed"].includes(body.type)) return fail("Wybierz rodzaj zbierania");
  const count = await Collector.countDocuments({ surveyId: survey._id });
  if (count >= 20) return fail("Można mieć najwyżej 20 sposobów zbierania");
  await Collector.create({
    surveyId: survey._id,
    teamId: ctx.teamId,
    type: body.type,
    name: COLLECTOR_LABELS[body.type],
    slug: await freshSlug(),
    status: "active",
    emailSubject: defaultEmailSubject(),
    emailBody: defaultEmailBody(),
  });
  return ok({ ok: true });
}
