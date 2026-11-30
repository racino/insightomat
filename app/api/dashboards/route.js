import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_dashboards", request, context);
}

export function POST(request, context) {
  return handleRest("create_dashboard", request, context);
}
