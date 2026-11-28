import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { MailSettings } from "@/components/MailSettings";
import { getSession } from "@/lib/auth";
import { resendConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { mailPublic } from "@/lib/mail";
import { Team } from "@/models";

export const metadata = { title: "Ustawienia" };

export default async function SettingsPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  await connectDb();
  const teamQuery = Team.findById(ctx.teamId);
  if (ctx.role === "owner") teamQuery.select("+smtp.passEnc");
  const team = await teamQuery.lean();
  if (!team) redirect("/");
  const mail = mailPublic(team);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageIntro title="Ustawienia" text="Poczta zespołu. Bez własnego SMTP wiadomości idą przez Resend." />
      <MailSettings
        canManage={ctx.role === "owner"}
        mail={ctx.role === "owner" ? mail : { mode: mail.mode }}
        resendReady={resendConfigured()}
        testEmail={ctx.user.email}
      />
    </div>
  );
}
