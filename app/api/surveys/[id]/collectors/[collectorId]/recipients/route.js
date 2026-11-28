import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("add_recipients", request, context);
}
