import { cookies } from "next/headers";
import { probePublic } from "@/lib/access";
import { fail, ok, readJson } from "@/lib/http";
import { inviteCookieName } from "@/lib/inviteGate";
import { unlockCookieName } from "@/lib/unlock";

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  const jar = await cookies();
  const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? body.answers : {};
  try {
    const result = await probePublic({
      slug,
      recipientToken: String(body.recipientToken || ""),
      unlockToken: jar.get(unlockCookieName(slug))?.value || "",
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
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
