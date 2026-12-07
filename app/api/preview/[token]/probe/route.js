import { probePreview } from "@/lib/access";
import { fail, ok, readJson } from "@/lib/http";

export async function POST(request, { params }) {
  const { token } = await params;
  const body = await readJson(request);
  const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? body.answers : {};
  try {
    const result = await probePreview({
      token,
      questionId: body.questionId,
      turns: body.turns,
      answers,
      locale: body.locale,
    });
    if (result.error) return fail(result.error, result.status || 400);
    return ok({ followUp: result.followUp, summary: result.summary, done: result.done });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET") || message.includes("OPENAI") || message.includes("AI")) {
      return fail(message, 500);
    }
    return fail("Could not ask a follow-up", 500);
  }
}
