import { summarizeResults } from "@/lib/ai";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { resultsBundle, surveyInTeam } from "@/lib/repo";
import { compactSummary } from "@/lib/summary";

export async function POST(_request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard(WRITE_ROLES);
  if (response) return response;
  const bundle = await resultsBundle(ctx.teamId, id, {});
  if (!bundle) return fail("Nie znaleziono ankiety", 404);
  if (!bundle.total) return fail("Brak odpowiedzi do podsumowania");
  try {
    const text = await summarizeResults(compactSummary(bundle.survey.title, bundle.summary, bundle.total));
    const survey = await surveyInTeam(ctx.teamId, id);
    survey.aiSummary = { text, responseCount: bundle.total, createdAt: new Date().toISOString() };
    survey.markModified("aiSummary");
    await survey.save();
    return ok({ summary: survey.aiSummary });
  } catch (error) {
    const message = error?.message || "";
    if (message.startsWith("AI ") || message.startsWith("Nie udało") || message.startsWith("Brak")) return fail(message);
    return fail("Nie udało się uzyskać odpowiedzi AI", 500);
  }
}
