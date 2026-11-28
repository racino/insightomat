import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("improve_question", request, context);
}
