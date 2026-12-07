import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/AccountSettings";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Account") };
}

export default async function AccountPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t } = await translator();
  return (
    <div className="space-y-6">
      <PageIntro title={t("Account")} text={t("Your name and the language of this account.")} />
      <SettingsTabs />
      <AccountSettings user={ctx.user} />
    </div>
  );
}
