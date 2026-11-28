import { handleRest } from "@/lib/account/dispatch";
import { fail, readJson } from "@/lib/http";

const actions = {
  switch: "switch_team",
  rename: "rename_team",
  invite: "invite_member",
  role: "change_member_role",
  remove: "remove_member",
  revoke: "revoke_invite",
};

export function GET(request, context) {
  return handleRest("get_team", request, context);
}

export async function POST(request, context) {
  const body = await readJson(request);
  const name = actions[body.action];
  if (!name) return fail("Nieznane polecenie");
  return handleRest(name, request, context, body);
}
