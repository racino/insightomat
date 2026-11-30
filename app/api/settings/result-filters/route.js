import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_result_filters", request, context);
}

export function POST(request, context) {
  return handleRest("create_result_filter", request, context);
}
