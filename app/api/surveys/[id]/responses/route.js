import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_responses", request, context);
}
