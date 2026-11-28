import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { normalizePages, normalizeTheme } from "@/lib/shape";
import { clampText } from "@/lib/text";

export async function PATCH(request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const body = await readJson(request);
  if (body.title != null) {
    const title = clampText(body.title, 200);
    if (!title) return fail("Podaj tytuł");
    survey.title = title;
  }
  if (body.description != null) survey.description = clampText(body.description, 4000);
  if (body.status != null) {
    if (!["draft", "open", "closed"].includes(body.status)) return fail("Nieprawidłowy status");
    survey.status = body.status;
  }
  if (body.pages != null) {
    const normalized = normalizePages(body.pages);
    if (!normalized.ok) return fail(normalized.error);
    survey.pages = normalized.pages;
    survey.markModified("pages");
  }
  if (body.theme != null) {
    survey.theme = normalizeTheme(body.theme);
    survey.markModified("theme");
  }
  await survey.save();
  return ok({ ok: true });
}
