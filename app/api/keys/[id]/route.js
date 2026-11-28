import { handleRest } from "@/lib/account/dispatch";

export function DELETE(request, context) {
  return handleRest("delete_api_key", request, context);
}
