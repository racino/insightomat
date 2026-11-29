import { cookies } from "next/headers";
import { checkCollectorPassword } from "@/lib/access";
import { fail, ok, readJson } from "@/lib/http";
import { signUnlock, unlockCookieName } from "@/lib/unlock";

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  try {
    const result = await checkCollectorPassword(slug, body.password, body.locale);
    if (result.error) return fail(result.error, result.status || 400);
    const jar = await cookies();
    jar.set(unlockCookieName(slug), await signUnlock(slug), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return ok({ ok: true });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się sprawdzić hasła", 500);
  }
}
