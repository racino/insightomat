import Link from "next/link";
import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { ApiKeys } from "@/components/ApiKeys";
import { MailSettings } from "@/components/MailSettings";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { resendConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { mailPublic } from "@/lib/mail";
import { ACCOUNT_EMAIL_LIMIT_MESSAGE, emailQuota } from "@/lib/usage";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/lib/styles";
import { ApiKey, Team } from "@/models";

export const metadata = { title: "Poczta i klucze" };

export default async function MailSettingsPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  await connectDb();
  const teamQuery = Team.findById(ctx.teamId);
  if (ctx.role === "owner") teamQuery.select("+smtp.passEnc");
  const team = await teamQuery.lean();
  if (!team) redirect("/");
  const [mail, quota] = [mailPublic(team), await emailQuota(ctx.teamId)];
  const keys = ctx.role === "owner"
    ? (await ApiKey.find({ teamId: ctx.teamId }).sort({ createdAt: -1 }).select("name prefix createdAt lastUsedAt").lean()).map((key) => ({
        id: String(key._id),
        name: key.name,
        prefix: key.prefix,
        createdAt: key.createdAt ? new Date(key.createdAt).toISOString() : null,
        lastUsedAt: key.lastUsedAt ? new Date(key.lastUsedAt).toISOString() : null,
      }))
    : [];
  return (
    <div className="space-y-6">
      <PageIntro title="Poczta i klucze" text="Poczta zespołu, klucze API i dokumentacja.">
        <Link className={buttonClass("secondary")} href="/dokumentacja"><Icon name="book" />Dokumentacja API</Link>
      </PageIntro>
      <SettingsTabs />
      <MailSettings
        canManage={ctx.role === "owner"}
        mail={ctx.role === "owner" ? mail : { mode: mail.mode }}
        resendReady={resendConfigured()}
        testEmail={ctx.user.email}
        emailLimitMessage={quota.reached ? ACCOUNT_EMAIL_LIMIT_MESSAGE : ""}
      />
      <ApiKeys canManage={ctx.role === "owner"} keys={keys} />
    </div>
  );
}
