import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthFrame } from "@/components/brand";
import { getSession } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { Invite } from "@/models";

export const metadata = { title: "Rejestracja" };

export default async function RegisterPage({ searchParams }) {
  const params = await searchParams;
  const inviteToken = typeof params.invite === "string" ? params.invite : "";
  let ctx = null;
  try {
    ctx = await getSession();
  } catch {
    ctx = null;
  }
  if (ctx) redirect(inviteToken ? `/zaproszenie/${inviteToken}` : "/");
  let email = "";
  if (inviteToken) {
    try {
      await connectDb();
      const invite = await Invite.findOne({ token: inviteToken, status: "pending", expiresAt: { $gt: new Date() } }).lean();
      if (invite) email = invite.email;
    } catch {
      email = "";
    }
  }
  return (
    <AuthFrame title="Załóż konto">
      <AuthForm mode="register" inviteToken={email ? inviteToken : ""} email={email} />
    </AuthFrame>
  );
}
