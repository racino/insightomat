import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("create_dummy_responses", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_dummy_responses", request, context);
}
