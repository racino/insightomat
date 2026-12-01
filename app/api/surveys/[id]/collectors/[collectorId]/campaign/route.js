import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("save_campaign", request, context);
}
