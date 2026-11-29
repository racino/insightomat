import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_recipients", request, context);
}

export function POST(request, context) {
  return handleRest("add_recipients", request, context);
}
