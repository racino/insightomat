import { cookies } from "next/headers";
import { saveInviteDraft } from "@/lib/access";
import { fail, ok, readJson } from "@/lib/http";
import { captchaCookieName, inviteCookieName } from "@/lib/inviteGate";

const CLOSED = {
  closed_code: "Ten kod został już użyty.",
  closed_done: "Ta ankieta została już wypełniona.",
  closed_invite: "Otwórz ankietę z osobistego linku z zaproszenia.",
  closed_invite_bad: "Ten link zaproszenia jest nieprawidłowy.",
};

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  const jar = await cookies();
  try {
    const result = await saveInviteDraft(slug, String(body.token || ""), {
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
      captchaCookie: jar.get(captchaCookieName(slug))?.value || "",
      answers: body.answers,
      pageId: body.pageId,
    });
    if (result.error) return fail(CLOSED[result.error] || result.error, result.status || 400);
    return ok({ ok: true });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zapisać szkicu", 500);
  }
}
