import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { MAX_LOGO_BYTES, clearSurveyLogo, imageType, saveSurveyLogo } from "@/lib/logo";
import { surveyInTeam } from "@/lib/repo";

export const dynamic = "force-dynamic";

async function ownedSurvey(id, roles) {
  const { ctx, response } = await guard(roles);
  if (response) return { response };
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return { response: fail("Nie znaleziono ankiety", 404) };
  return { survey };
}

function storageError(error) {
  if (error?.message === "Brak konfiguracji R2") return fail(error.message, 500);
  return fail("Nie udało się zapisać logo", 500);
}

export async function POST(request, { params }) {
  const { id } = await params;
  const { survey, response } = await ownedSurvey(id, WRITE_ROLES);
  if (response) return response;
  let form;
  try {
    form = await request.formData();
  } catch {
    return fail("Wybierz plik logo");
  }
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") return fail("Wybierz plik logo");
  if (file.size > MAX_LOGO_BYTES) return fail("Logo może mieć najwyżej 1 MB");
  const bytes = Buffer.from(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType) return fail("Dozwolone formaty: PNG, JPEG, WebP i GIF");
  try {
    const saved = await saveSurveyLogo(survey, bytes, contentType);
    if (!saved) return fail("Nie znaleziono ankiety", 404);
    return ok(saved);
  } catch (error) {
    return storageError(error);
  }
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const { survey, response } = await ownedSurvey(id, WRITE_ROLES);
  if (response) return response;
  try {
    return ok(await clearSurveyLogo(survey));
  } catch (error) {
    return storageError(error);
  }
}
