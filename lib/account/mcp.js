import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ACCOUNT_OPERATIONS } from "@/lib/account/catalog";
import { AccountError } from "@/lib/account/errors";
import { runOperation } from "@/lib/account/operations";
import { normalizeLocale } from "@/lib/locale";
import { presentMessage } from "@/lib/usage";

function zodField(spec, locale) {
  let field;
  if (Array.isArray(spec.enum) && spec.enum.length > 1) field = z.enum(spec.enum);
  else if (Array.isArray(spec.enum) && spec.enum.length === 1) field = z.literal(spec.enum[0]);
  else if (spec.type === "number") field = z.number();
  else if (spec.type === "boolean") field = z.boolean();
  else if (spec.type === "array") field = z.array(z.any());
  else if (spec.type === "object" || spec.type === "any") field = z.any();
  else field = z.string();
  if (spec.description) field = field.describe(presentMessage(locale, spec.description));
  if (!spec.required) field = field.optional();
  return field;
}

export function createAccountMcpServer(ctx) {
  const locale = normalizeLocale(ctx?.user?.locale);
  const server = new McpServer({ name: "ankiety", version: "1.0.0" });
  for (const operation of ACCOUNT_OPERATIONS) {
    if (!operation.mcp) continue;
    const inputSchema = {};
    for (const [key, spec] of Object.entries(operation.args || {})) inputSchema[key] = zodField(spec, locale);
    server.registerTool(
      operation.name,
      {
        description: [operation.summary, operation.note].filter(Boolean).map((text) => presentMessage(normalizeLocale(ctx?.user?.locale), text)).join(" "),
        inputSchema,
        annotations: {
          readOnlyHint: !operation.mutates,
          destructiveHint: operation.method === "DELETE" || /^(delete_|remove_|revoke_|discard_)/.test(operation.name),
        },
      },
      async (args) => {
        try {
          const data = await runOperation(operation.name, ctx, args || {});
          return { content: [{ type: "text", text: JSON.stringify(data ?? {}) }] };
        } catch (error) {
          const message = presentMessage(locale, error instanceof AccountError ? error.message : "Could not perform this operation");
          return { content: [{ type: "text", text: JSON.stringify({ error: message }) }], isError: true };
        }
      }
    );
  }
  return server;
}
