import { handleRest } from "@/lib/account/dispatch";

export function PATCH(request, context) {
  return handleRest("rename_folder", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_folder", request, context);
}
