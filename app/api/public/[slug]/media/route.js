import { cookies } from "next/headers";
import { preparePublicMedia } from "@/lib/access";
import { fail, ok } from "@/lib/http";
import { MEDIA_MAX_BYTES } from "@/lib/recording";
import { inviteCookieName } from "@/lib/inviteGate";
import { unlockCookieName } from "@/lib/unlock";

export async function POST(request, { params }) {
  const { slug } = await params;
  let form;
  try {
    form = await request.formData();
  } catch {
    return fail("Nie udało się odczytać nagrania", 400);
  }
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") return fail("Brak nagrania", 400);
  if (file.size > MEDIA_MAX_BYTES) return fail("Nagranie jest za duże", 400);
  const jar = await cookies();
  try {
    const result = await preparePublicMedia({
      slug,
      recipientToken: String(form.get("recipientToken") || ""),
      unlockToken: jar.get(unlockCookieName(slug))?.value || "",
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
      questionId: form.get("questionId"),
      contentType: file.type,
      size: file.size,
      durationMs: form.get("durationMs"),
      locale: form.get("locale"),
      readBody: () => file.arrayBuffer(),
    });
    if (result.error) return fail(result.error, result.status || 400);
    return ok({ key: result.key, contentType: result.contentType, size: result.size });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zapisać nagrania", 500);
  }
}
