import { cookies } from "next/headers";
import { preparePublicFile } from "@/lib/access";
import { FILE_MAX_MB } from "@/lib/files";
import { fail, ok } from "@/lib/http";
import { inviteCookieName } from "@/lib/inviteGate";
import { unlockCookieName } from "@/lib/unlock";

const ABSOLUTE_MAX_BYTES = FILE_MAX_MB * 1024 * 1024;

export async function POST(request, { params }) {
  const { slug } = await params;
  let form;
  try {
    form = await request.formData();
  } catch {
    return fail("Nie udało się odczytać pliku", 400);
  }
  const file = form.get("file");
  if (!file || typeof file.arrayBuffer !== "function") return fail("Brak pliku", 400);
  if (file.size > ABSOLUTE_MAX_BYTES) return fail("Plik jest za duży", 400);
  const jar = await cookies();
  try {
    const result = await preparePublicFile({
      slug,
      recipientToken: String(form.get("recipientToken") || ""),
      unlockToken: jar.get(unlockCookieName(slug))?.value || "",
      inviteSession: jar.get(inviteCookieName(slug))?.value || "",
      questionId: form.get("questionId"),
      name: file.name,
      contentType: file.type,
      size: file.size,
      locale: form.get("locale"),
      readBody: () => file.arrayBuffer(),
    });
    if (result.error) return fail(result.error, result.status || 400);
    return ok({ key: result.key, name: result.name, contentType: result.contentType, size: result.size });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zapisać pliku", 500);
  }
}
