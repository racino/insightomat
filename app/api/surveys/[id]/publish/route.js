import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { publishDraft } from "@/lib/revisions";

export async function POST(_request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const result = await publishDraft(survey, { id: ctx.user.id, name: ctx.user.name });
  if (result.error) return fail(result.error, result.status || 400);
  return ok(result);
}
