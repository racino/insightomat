import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("import_translations", request, context);
}
