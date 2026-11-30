import { handleRest } from "@/lib/account/dispatch";

export function PATCH(request, context) {
  return handleRest("update_result_filter", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_result_filter", request, context);
}
