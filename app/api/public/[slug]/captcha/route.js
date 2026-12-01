import { cookies } from "next/headers";
import { fail, ok, readJson } from "@/lib/http";
import { captchaCookieName, signCaptcha, verifyTurnstile } from "@/lib/inviteGate";

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  const recipientToken = String(body.recipientToken || "");
  if (!recipientToken) return fail("Brak zaproszenia", 400);
  try {
    const passed = await verifyTurnstile(body.token, request.headers.get("x-forwarded-for") || "");
    if (!passed) return fail("Nie udało się potwierdzić captchy", 400);
    const jar = await cookies();
    jar.set(captchaCookieName(slug), await signCaptcha({ slug, token: recipientToken }), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return ok({ ok: true });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się potwierdzić captchy", 500);
  }
}
