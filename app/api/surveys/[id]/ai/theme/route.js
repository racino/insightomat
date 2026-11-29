import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("theme_from_logo", request, context);
}
