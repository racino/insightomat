import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_languages", request, context);
}

export function PATCH(request, context) {
  return handleRest("update_languages", request, context);
}
