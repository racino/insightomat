import { markOpened } from "@/lib/access";
import { ok, readJson } from "@/lib/http";

export async function POST(request, { params }) {
  const { slug } = await params;
  const body = await readJson(request);
  try {
    await markOpened(slug, String(body.token || ""));
  } catch {
    return ok({ ok: true });
  }
  return ok({ ok: true });
}
