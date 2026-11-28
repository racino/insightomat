import { buildOpenApi } from "@/lib/account/openapi";
import { ok } from "@/lib/http";

export function GET() {
  return ok(buildOpenApi());
}
