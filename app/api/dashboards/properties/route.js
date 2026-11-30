import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("dashboard_properties", request, context);
}
