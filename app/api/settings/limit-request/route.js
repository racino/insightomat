import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("request_limit_unlock", request, context);
}
