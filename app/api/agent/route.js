import { runAgent } from "@/lib/account/agent";
import { describeScreen } from "@/lib/screenContext";
import { ACCOUNT_TOKEN_LIMIT_MESSAGE, presentMessage } from "@/lib/usage";
import { guard } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { fail, readJson } from "@/lib/http";
import { normalizeLocale } from "@/lib/locale";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function historyOf(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string" && item.content.trim())
    .slice(-20)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 4000) }));
}

function publicError(error) {
  const message = error?.message || "";
  if (
    message === ACCOUNT_TOKEN_LIMIT_MESSAGE ||
    message.startsWith("AI ") ||
    message.startsWith("Nie udało") ||
    message.startsWith("Brak") ||
    message.startsWith("Klucz") ||
    message.startsWith("Wybrany") ||
    message.startsWith("Could not") ||
    message.startsWith("Missing") ||
    message.startsWith("OPENAI") ||
    message.startsWith("Selected")
  ) {
    return message;
  }
  return "Could not get an AI response";
}

export async function POST(request) {
  const { ctx, response } = await guard();
  if (response) return response;
  const locale = normalizeLocale(ctx.user?.locale);
  if (!aiEnabled()) return fail(presentMessage(locale, "OPENAI_API_KEY is not set"));
  const body = await readJson(request);
  const messages = historyOf(body.messages);
  if (!messages.length || messages.at(-1).role !== "user") return fail(presentMessage(locale, "Write a message"));
  const screen = body.screen && typeof body.screen === "object"
    ? describeScreen(body.screen.path, body.screen.search, locale)
    : "";

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event) => {
        if (closed) return false;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          return true;
        } catch {
          closed = true;
          return false;
        }
      };
      try {
        const result = await runAgent(ctx, messages, send, screen, locale);
        send({ type: "reply", text: result.reply || presentMessage(locale, "Done."), changed: Boolean(result.changed) });
      } catch (error) {
        send({ type: "error", text: presentMessage(locale, publicError(error)) });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          // strumień jest już zamknięty
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}