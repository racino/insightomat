import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { editorView, saveDraft } from "@/lib/revisions";

function authorOf(ctx) {
  return { id: ctx.user.id, name: ctx.user.name };
}

export async function PATCH(request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const body = await readJson(request);
  if (body.status != null) {
    if (!["draft", "open", "closed"].includes(body.status)) return fail("Nieprawidłowy status");
    survey.status = body.status;
  }
  const hasContent = ["title", "description", "pages", "theme"].some((key) => body[key] != null);
  if (hasContent) {
    const result = await saveDraft(survey, body, authorOf(ctx));
    if (result.error) return fail(result.error);
    return ok({ ok: true, hasUnpublishedChanges: result.hasUnpublishedChanges, previewUrl: result.previewUrl });
  }
  if (body.status != null) await survey.save();
  const view = editorView(survey);
  return ok({ ok: true, hasUnpublishedChanges: view.hasUnpublishedChanges, previewUrl: view.previewUrl });
}
