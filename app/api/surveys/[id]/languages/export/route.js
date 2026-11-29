import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("export_translations", request, context);
}
