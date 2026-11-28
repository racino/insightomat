import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_revisions", request, context);
}

export function POST(request, context) {
  return handleRest("save_revision", request, context);
}
