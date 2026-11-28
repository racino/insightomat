import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("download_structure", request, context);
}
