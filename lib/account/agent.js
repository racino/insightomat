import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { operationByName } from "@/lib/account/catalog";
import { createAccountMcpServer } from "@/lib/account/mcp";
import { chatMessage } from "@/lib/ai";
import { BRAND_NAME } from "@/lib/config";
import { normalizeLocale } from "@/lib/locale";
import { ACCOUNT_TOKEN_LIMIT_MESSAGE, recordUsage, tokenQuota } from "@/lib/usage";

function systemPrompt(locale = "en") {
  const lang = normalizeLocale(locale) === "pl" ? "Polish" : "English";
  return [
    `You are the account agent for ${BRAND_NAME}. The user is signed in to their active team.`,
    "Carry out requests with tools. Do not invent IDs, surveys, or counts — read them first.",
    "You may use a survey ID from the user's screen without listing surveys again.",
    `Reply briefly in ${lang} using markdown: paragraphs, lists, emphasis, links, and short code snippets. Say what changed.`,
    `Any survey copy you create or edit must be written in ${lang}. Do not mix languages.`,
    "Publish, send, delete, or change access only when the user explicitly asks.",
    "Edit mailing content with revise_mailing_draft. That tool saves a draft and does not publish. Call publish_mailing, arm_campaign, send_invitations, send_reminders, queue_followup, and send_mailing_test only on a clear request. Send to one person with the email or single argument, not the whole batch. Give campaign deadlines as Warsaw local time.",
    "Do not reveal SMTP passwords or API key prefixes. Return a raw API key only immediately after creating it.",
  ].join(" ");
}

function clip(text) {
  const value = String(text || "");
  return value.length > 12000 ? `${value.slice(0, 12000)}…` : value;
}

function toolError(result) {
  const text = (result?.content || []).map((item) => item.text || "").join("\n").trim();
  try {
    const data = JSON.parse(text);
    if (typeof data?.error === "string" && data.error.trim()) return data.error.trim();
  } catch {
    // treść nie jest JSON-em
  }
  return text || "Nie udało się wykonać operacji";
}

async function meteredChat(ctx, options) {
  const quota = await tokenQuota(ctx.teamId);
  if (quota.reached) throw new Error(ACCOUNT_TOKEN_LIMIT_MESSAGE);
  const { message, usage } = await chatMessage(options);
  await recordUsage({
    teamId: ctx.teamId,
    userId: ctx.user?.id,
    tokens: usage?.tokens || 0,
    promptTokens: usage?.promptTokens || 0,
    completionTokens: usage?.completionTokens || 0,
  });
  return message;
}

async function withAccountMcp(ctx, run) {
  const server = createAccountMcpServer(ctx);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ankiety-agent", version: "1.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    return await run(client);
  } finally {
    await client.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

export async function runAgent(ctx, history, emit = () => {}, screenNote = "", locale = "en") {
  const lang = normalizeLocale(locale);
  const polish = lang === "pl";
  return withAccountMcp({ ...ctx, forModel: true }, async (client) => {
    const listed = await client.listTools();
    const tools = (listed.tools || []).map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description || tool.name,
        parameters: tool.inputSchema || { type: "object", properties: {} },
      },
    }));
    const note = String(screenNote || "").trim();
    const prior = history.slice(0, -1);
    const last = history.at(-1);
    const messages = [
      { role: "system", content: systemPrompt(lang) },
      ...prior,
      ...(note ? [{ role: "system", content: note }] : []),
      ...(last ? [last] : []),
    ];
    let changed = false;
    for (let round = 0; round < 8; round += 1) {
      const message = await meteredChat(ctx, { messages, tools, maxTokens: 1400 });
      const calls = message.tool_calls || [];
      messages.push({
        role: "assistant",
        content: calls.length ? message.content || null : message.content || "",
        ...(calls.length ? { tool_calls: calls } : {}),
      });
      if (!calls.length) return { reply: message.content || "", changed };
      for (const call of calls) {
        let args = {};
        try {
          args = JSON.parse(call.function?.arguments || "{}");
        } catch {
          args = {};
        }
        if (!args || typeof args !== "object" || Array.isArray(args)) args = {};
        const name = call.function?.name || "";
        const operation = operationByName(name);
        if (emit({ type: "step", text: operation?.summary || (polish ? "Wykonuję operację." : "Running operation.") }) === false) {
          return {
            reply: polish ? "Przerwałem, bo połączenie zostało zamknięte." : "Stopped because the connection closed.",
            changed,
          };
        }
        let result;
        try {
          result = await client.callTool({ name, arguments: args });
        } catch (error) {
          result = { isError: true, content: [{ type: "text", text: error?.message || "Nie udało się wykonać operacji" }] };
        }
        const text = clip((result.content || []).map((item) => item.text || "").join("\n"));
        if (result.isError) {
          emit({ type: "step", text: toolError(result), error: true });
        } else if (operation?.mutates) {
          changed = true;
          emit({ type: "changed" });
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: text || "{}" });
      }
    }
    messages.push({
      role: "user",
      content: polish
        ? "Podsumuj wykonane działania i nie wywołuj kolejnych narzędzi."
        : "Summarize what was done and do not call more tools.",
    });
    const message = await meteredChat(ctx, { messages, tools, maxTokens: 800 });
    return {
      reply:
        message.content ||
        (polish ? "Zatrzymałem się po kilku krokach." : "Stopped after several steps."),
      changed,
    };
  });
}
