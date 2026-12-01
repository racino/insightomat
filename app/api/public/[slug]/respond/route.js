import { cookies } from "next/headers";
import { submitResponse } from "@/lib/access";
import { fail, ok, readJson } from "@/lib/http";
import { captchaCookieName, inviteCookieName } from "@/lib/inviteGate";
import { unlockCookieName } from "@/lib/unlock";

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  const jar = await cookies();
  const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? body.answers : {};
  try {
    const result = await submitResponse({
      slug,
      recipientToken: String(body.recipientToken || ""),
      unlockToken: jar.get(unlockCookieName(slug))?.value || "",
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
      captchaCookie: jar.get(captchaCookieName(slug))?.value || "",
      answers,
      path: body.path,
      startedAt: body.startedAt,
      params: body.params,
      locale: body.locale,
    });
    if (result.error) return fail(result.error, result.status || 400);
    return ok({ ok: true });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zapisać odpowiedzi", 500);
  }
}
