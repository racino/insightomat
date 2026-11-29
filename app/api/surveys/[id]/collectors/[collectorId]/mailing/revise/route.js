import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("revise_mailing_draft", request, context);
}
