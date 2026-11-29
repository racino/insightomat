import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("activate_branch_import", request, context);
}
