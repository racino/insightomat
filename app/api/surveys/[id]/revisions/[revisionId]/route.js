import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { restoreRevision } from "@/lib/revisions";

export async function POST(request, { params }) {
  const { id, revisionId } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const body = await readJson(request);
  if (body.target !== "draft" && body.target !== "live") return fail("Wybierz, czy wczytać kopię roboczą, czy opublikować");
  const result = await restoreRevision(survey, revisionId, body.target, { id: ctx.user.id, name: ctx.user.name });
  if (result.error) return fail(result.error, result.status || 400);
  return ok(result);
}
