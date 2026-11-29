import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("send_mailing_test", request, context);
}
