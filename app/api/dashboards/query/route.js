import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("query_dashboard", request, context);
}
