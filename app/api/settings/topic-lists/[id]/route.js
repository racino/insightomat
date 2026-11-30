import { handleRest } from "@/lib/account/dispatch";

export function PATCH(request, context) {
  return handleRest("update_topic_list", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_topic_list", request, context);
}
