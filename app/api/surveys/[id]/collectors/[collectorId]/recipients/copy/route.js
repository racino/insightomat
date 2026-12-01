import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("copy_recipients", request, context);
}
