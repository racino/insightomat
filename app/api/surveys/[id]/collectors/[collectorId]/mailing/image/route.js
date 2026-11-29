import { handleRest } from "@/lib/account/dispatch";

export function POST(request, context) {
  return handleRest("mailing_from_image", request, context);
}
