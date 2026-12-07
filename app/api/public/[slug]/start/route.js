import { cookies } from "next/headers";
import { markStarted } from "@/lib/access";
import { fail, ok, readJson } from "@/lib/http";
import { chromeText } from "@/lib/i18n";
import { captchaCookieName, inviteCookieName } from "@/lib/inviteGate";

const CLOSED = {
  closed_code: chromeText("chrome.closed_code", "en"),
  closed_done: chromeText("chrome.closed_done", "en"),
};

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  const jar = await cookies();
  try {
    const result = await markStarted(slug, String(body.token || ""), {
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
      captchaCookie: jar.get(captchaCookieName(slug))?.value || "",
      answers: body.answers,
      pageId: body.pageId,
    });
    if (result.error) return fail(CLOSED[result.error] || result.error, result.status || 400);
    if (result.session) {
      jar.set(inviteCookieName(slug), result.session, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return ok({ ok: true });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Could not save the start", 500);
  }
}
