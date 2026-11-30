import { handleRest } from "@/lib/account/dispatch";

export const maxDuration = 300;

export function GET(request, context) {
  return handleRest("list_surveys", request, context);
}

export function POST(request, context) {
  return handleRest("create_survey", request, context);
}
