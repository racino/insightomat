import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_dashboard", request, context);
}

export function PATCH(request, context) {
  return handleRest("update_dashboard", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_dashboard", request, context);
}
