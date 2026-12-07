import { fail, ok, readJson } from "@/lib/http";
import { verifyTurnstile } from "@/lib/inviteGate";
import { chatConfigured, contactNotice, postChat } from "@/lib/notify";
import { contactTopic } from "@/lib/site";
import { clampText, isEmail } from "@/lib/text";

export async function POST(request) {
  const body = await readJson(request);
  if (String(body.website || "").trim()) return ok({ ok: true });

  const name = clampText(body.name, 120);
  const email = clampText(body.email, 200).toLowerCase();
  const company = clampText(body.company, 160);
  const topic = contactTopic(body.topic);
  const message = clampText(body.message, 4000);
  const page = clampText(body.page, 200);

  if (!name) return fail("Enter your name");
  if (!isEmail(email)) return fail("Enter a valid email address");
  if (!topic) return fail("Choose a topic");
  if (message.length < 10) return fail("Tell us a little more in the message");

  const passed = await verifyTurnstile(body.token, request.headers.get("x-forwarded-for") || "").catch(() => false);
  if (!passed) return fail("Could not verify captcha");

  if (!chatConfigured()) return fail("The contact form is not available right now. Please try again later.", 503);
  try {
    await postChat(contactNotice({ name, email, company, topic: topic.label, message, page }));
  } catch (error) {
    console.error("Contact form:", String(error?.message || error).slice(0, 200));
    return fail("We could not send your message. Please try again in a moment.", 503);
  }
  return ok({ ok: true });
}
