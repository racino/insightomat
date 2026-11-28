import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("summarize_results", request, context);
}
