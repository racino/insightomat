import { buildOpenApi } from "@/lib/account/openapi";
import { ok } from "@/lib/http";
import { getLocale } from "@/lib/locale/server";

export async function GET() {
  return ok(buildOpenApi(await getLocale()));
}
