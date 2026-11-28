import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_api_keys", request, context);
}

export function POST(request, context) {
  return handleRest("create_api_key", request, context);
}
