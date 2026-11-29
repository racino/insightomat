import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_response_media", request, context);
}
