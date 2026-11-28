import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("publish_survey", request, context);
}
