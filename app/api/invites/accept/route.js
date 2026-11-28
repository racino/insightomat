import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("accept_invite", request, context);
}
