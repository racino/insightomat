import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("create_collector", request, context);
}
