import { handleRest } from "@/lib/account/dispatch";

export function PATCH(request, context) {
  return handleRest("update_recipient", request, context);
}
