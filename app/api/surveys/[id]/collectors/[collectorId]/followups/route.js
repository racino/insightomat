import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("queue_followup", request, context);
}
