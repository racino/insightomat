import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_node_access", request, context);
}

export function PUT(request, context) {
  return handleRest("save_node_access", request, context);
}
