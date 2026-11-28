import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("restore_revision", request, context);
}
