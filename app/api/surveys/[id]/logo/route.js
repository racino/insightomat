import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { MAX_LOGO_BYTES, clearSurveyLogo, imageType, logoResponse, readSurveyLogo, saveSurveyLogo } from "@/lib/logo";
import { surveyInTeam } from "@/lib/repo";

export const dynamic = "force-dynamic";

async function ownedSurvey(id, roles) {
  const { ctx, response } = await guard(roles);
  if (response) return { response };
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return { response: fail("Nie znaleziono ankiety", 404) };
  return { survey };
}

export async function GET(_request, { params }) {
  const { id } = await params;
  const { survey, response } = await ownedSurvey(id);
  if (response) return response;
  const file = await readSurveyLogo(survey._id);
  if (!file) return fail("Brak logo", 404);
  return logoResponse(file, "private");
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
  const saved = await saveSurveyLogo(survey, bytes, contentType);
  if (!saved) return fail("Nie znaleziono ankiety", 404);
  return ok(saved);
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const { survey, response } = await ownedSurvey(id, WRITE_ROLES);
  if (response) return response;
  return ok(await clearSurveyLogo(survey));
}
