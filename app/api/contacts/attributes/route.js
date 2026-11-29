import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_attribute_keys", request, context);
}
