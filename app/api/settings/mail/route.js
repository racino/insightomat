import { handleRest } from "@/lib/account/dispatch";

export function GET(request, context) {
  return handleRest("get_mail_settings", request, context);
}

export function PUT(request, context) {
  return handleRest("save_mail_settings", request, context);
}

export function DELETE(request, context) {
  return handleRest("delete_mail_settings", request, context);
}

export function POST(request, context) {
  return handleRest("send_test_mail", request, context);
}
