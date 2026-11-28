import { checkPassword, createSession } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { isEmail } from "@/lib/text";
import { Membership, User } from "@/models";

export async function POST(request) {
  try {
    const body = await readJson(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!isEmail(email) || !password) return fail("Nieprawidłowy e-mail lub hasło", 401);
    await connectDb();
    const user = await User.findOne({ email });
    if (!user || !(await checkPassword(password, user.passwordHash))) return fail("Nieprawidłowy e-mail lub hasło", 401);
    const membership = await Membership.findOne({ userId: user._id });
    if (!membership) return fail("Konto nie ma zespołu", 403);
    await createSession(user._id, membership.teamId);
    return ok({ ok: true });
  } catch (error) {
    const message = error?.message || "";
    if (message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")) return fail(message, 500);
    return fail("Nie udało się zalogować", 500);
  }
}
