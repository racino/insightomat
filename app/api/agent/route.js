import { runAgent } from "@/lib/account/agent";
import { describeScreen } from "@/lib/screenContext";
import { ACCOUNT_TOKEN_LIMIT_MESSAGE } from "@/lib/usage";
import { guard } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { fail, readJson } from "@/lib/http";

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
    message.startsWith("Wybrany")
  ) {
    return message;
  }
  return "Nie udało się uzyskać odpowiedzi AI";
}

export async function POST(request) {
  const { ctx, response } = await guard();
  if (response) return response;
  if (!aiEnabled()) return fail("Brak klucza OPENAI_API_KEY");
  const body = await readJson(request);
  const messages = historyOf(body.messages);
  if (!messages.length || messages.at(-1).role !== "user") return fail("Napisz wiadomość");
  const screen = body.screen && typeof body.screen === "object"
    ? describeScreen(body.screen.path, body.screen.search)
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
        const result = await runAgent(ctx, messages, send, screen);
        send({ type: "reply", text: result.reply || "Gotowe.", changed: Boolean(result.changed) });
      } catch (error) {
        send({ type: "error", text: publicError(error) });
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
