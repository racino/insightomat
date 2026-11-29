import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("list_branch_imports", request, context);
}

export function POST(request, context) {
  return handleRest("import_branches", request, context);
}
