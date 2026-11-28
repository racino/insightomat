import { handleRest } from "@/lib/account/dispatch";

export function PATCH(request, context) {
  return handleRest("update_collector", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_collector", request, context);
}
