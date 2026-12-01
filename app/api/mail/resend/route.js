import { verifyResendSignature } from "@/lib/campaign";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http";
import { Recipient } from "@/models";

export async function POST(request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET || "";
  if (!secret) return fail("Brak sekretu", 404);
  const raw = await request.text();
  if (!verifyResendSignature(raw, request.headers, secret)) return fail("Nieprawidłowy podpis", 401);
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return fail("Nieprawidłowe zdarzenie", 400);
  }
  const type = String(event?.type || "");
  if (type !== "email.bounced" && type !== "email.complained") return ok({ ok: true });
  const providerId = String(event?.data?.email_id || "");
  if (!providerId) return ok({ ok: true });
  await connectDb();
  const recipient = await Recipient.findOne({ providerId }).select("status");
  if (!recipient || recipient.status === "completed" || recipient.status === "started") return ok({ ok: true });
  recipient.status = "rejected";
  recipient.rejectReason = type === "email.complained" ? "Oznaczono jako skargę" : "Serwer odrzucił wiadomość";
  await recipient.save();
  return ok({ ok: true });
}
