import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_recipient_sources", request, context);
}
