import { runAgent } from "@/lib/account/agent";
import { guard } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { fail, ok, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function historyOf(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
    .slice(-20)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 4000) }));
}

export async function POST(request) {
  const { ctx, response } = await guard();
  if (response) return response;
  if (!aiEnabled()) return fail("Brak klucza OPENAI_API_KEY");
  const body = await readJson(request);
  const messages = historyOf(body.messages);
  if (!messages.length || messages.at(-1).role !== "user") return fail("Napisz wiadomość");
  try {
    return ok(await runAgent(ctx, messages));
  } catch (error) {
    const message = error?.message || "";
    if (
      message.startsWith("AI ") ||
      message.startsWith("Nie udało") ||
      message.startsWith("Brak") ||
      message.startsWith("Klucz") ||
      message.startsWith("Wybrany")
    ) {
      return fail(message);
    }
    return fail("Nie udało się uzyskać odpowiedzi AI", 500);
  }
}
