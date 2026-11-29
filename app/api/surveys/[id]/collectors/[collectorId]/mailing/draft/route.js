import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("save_mailing_draft", request, context);
}
