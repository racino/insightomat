import { handleRest } from "@/lib/account/dispatch";
import { fail, readJson } from "@/lib/http";
import { normalizeLocale } from "@/lib/locale";
import { readLangCookie } from "@/lib/locale/server";
import { presentMessage } from "@/lib/usage";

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
  if (!name) {
    const locale = normalizeLocale(await readLangCookie());
    return fail(presentMessage(locale, "Unknown command"));
  }
  return handleRest(name, request, context, body);
}