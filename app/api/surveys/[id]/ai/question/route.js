import { improveQuestion } from "@/lib/ai";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { listQuestions } from "@/lib/logic";
import { surveyInTeam } from "@/lib/repo";

export async function POST(request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const body = await readJson(request);
  const question = listQuestions(survey).find((item) => item.id === body.question?.id);
  if (!question) return fail("Nie znaleziono pytania", 404);
  try {
    const suggestion = await improveQuestion(question);
    return ok({ suggestion });
  } catch (error) {
    const message = error?.message || "";
    if (message.startsWith("AI ") || message.startsWith("Nie udało") || message.startsWith("Brak")) return fail(message);
    return fail("Nie udało się uzyskać odpowiedzi AI", 500);
  }
}
