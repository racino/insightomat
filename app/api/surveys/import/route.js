import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { createSurvey } from "@/lib/repo";
import { readSurveyFile } from "@/lib/transfer";

export async function POST(request) {
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const body = await readJson(request);
  const parsed = readSurveyFile(body);
  if (!parsed.ok) return fail(parsed.error || "Nie udało się odczytać pliku");
  try {
    const survey = await createSurvey({
      teamId: ctx.teamId,
      userId: ctx.user.id,
      draft: parsed.survey,
      preserveStatus: true,
    });
    return ok({ id: String(survey._id) });
  } catch (error) {
    const message = error?.message || "";
    if (/^(Ankieta|Nie udało)/.test(message)) return fail(message);
    return fail("Nie udało się zaimportować ankiety", 500);
  }
}
