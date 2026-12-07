import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_me", request, context);
}

export function PATCH(request, context) {
  return handleRest("update_me", request, context);
}
