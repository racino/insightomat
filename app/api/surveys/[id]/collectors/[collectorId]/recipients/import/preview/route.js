import { handleRest } from "@/lib/account/dispatch";

export const maxDuration = 300;

export function POST(request, context) {
  return handleRest("preview_recipient_import", request, context);
}
