import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { nodeAccess } from "@/lib/library";
import { MAX_LOGO_BYTES, imageType, logoMeta, storeSurveyLogo } from "@/lib/logo";
import { deleteR2Object } from "@/lib/r2";
import { editorView, saveDraft } from "@/lib/revisions";
import { surveyInTeam } from "@/lib/repo";

export const dynamic = "force-dynamic";

async function ownedSurvey(id) {
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return { response };
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey || (await nodeAccess(ctx, "survey", id)) !== "edit") return { response: fail("Nie znaleziono ankiety", 404) };
  return { ctx, survey };
}

function storageError(error) {
  if (error?.message === "Brak konfiguracji R2") return fail(error.message, 500);
  if (error?.message === "Podaj tytuł") return fail(error.message);
  return fail("Nie udało się zapisać logo", 500);
}

function authorOf(ctx) {
  return { id: ctx.user.id, name: ctx.user.name };
}

function logoResponse(survey, result) {
  const view = editorView(survey);
  return ok({
    ...logoMeta(survey, view.logo),
    hasUnpublishedChanges: result.hasUnpublishedChanges,
    previewUrl: result.previewUrl,
  });
}

export async function POST(request, { params }) {
  const { id } = await params;
  const { ctx, survey, response } = await ownedSurvey(id);
  if (response) return response;
  let form;
  try {
    form = await request.formData();
  } catch {
    return fail("Wybierz plik logo");
  }
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") return fail("Wybierz plik logo");
  if (file.size > MAX_LOGO_BYTES) return fail(`Logo może mieć najwyżej ${MAX_LOGO_BYTES / 1_000_000} MB`);
  const bytes = Buffer.from(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType) return fail("Dozwolone formaty: PNG, JPEG, WebP i GIF");
  let stored = null;
  try {
    stored = await storeSurveyLogo(survey._id, bytes, contentType, survey.teamId, ctx.user.id);
    const result = await saveDraft(survey, { logo: stored }, authorOf(ctx));
    if (result.error) throw new Error(result.error);
    return logoResponse(survey, result);
  } catch (error) {
    const kept = stored?.key && (String(survey.draft?.logo?.key || "") === stored.key || String(survey.logo?.key || "") === stored.key);
    if (stored?.key && !kept) await deleteR2Object(stored.key).catch(() => {});
    return storageError(error);
  }
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const { ctx, survey, response } = await ownedSurvey(id);
  if (response) return response;
  try {
    const result = await saveDraft(survey, { logo: { key: "", contentType: "", updatedAt: new Date() } }, authorOf(ctx));
    if (result.error) return fail(result.error);
    return logoResponse(survey, result);
  } catch (error) {
    return storageError(error);
  }
}
