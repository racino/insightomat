import { generateSurveyDraft } from "@/lib/ai";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { createSurvey } from "@/lib/repo";

export async function POST(request) {
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const body = await readJson(request);
  try {
    const draft = body.prompt ? await generateSurveyDraft(body.prompt) : null;
    const survey = await createSurvey({ teamId: ctx.teamId, userId: ctx.user.id, draft });
    return ok({ id: String(survey._id) });
  } catch (error) {
    const message = error?.message || "";
    if (/^(Opisz|Opis|AI |Nie udało|Brak|Ankieta|Klucz|Wybrany)/.test(message)) {
      return fail(message);
    }
    return fail("Nie udało się utworzyć ankiety", 500);
  }
}
