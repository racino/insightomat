import { handleRest } from "@/lib/account/dispatch";

export function PATCH(request, context) {
  return handleRest("set_survey_versioning", request, context);
}
