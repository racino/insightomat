import { handleRest } from "@/lib/account/dispatch";

export const maxDuration = 300;

export function POST(request, context) {
  return handleRest("import_recipients", request, context);
}
