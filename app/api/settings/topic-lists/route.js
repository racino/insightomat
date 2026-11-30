import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_topic_lists", request, context);
}

export function POST(request, context) {
  return handleRest("create_topic_list", request, context);
}
