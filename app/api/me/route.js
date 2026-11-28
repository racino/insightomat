import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_me", request, context);
}
