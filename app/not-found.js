import Link from "next/link";
import { AuthFrame, linkButton } from "@/components/brand";
import { Icon } from "@/components/icons";
import { translator } from "@/lib/locale/server";

export default async function NotFound() {
  const { t } = await translator();
  return (
    <AuthFrame title={t("Page not found")}>
      <p className="text-sm text-muted">{t("This address does not lead to a survey or the panel.")}</p>
      <Link className={`${linkButton()} mt-4`} href="/surveys"><Icon name="arrow-left" />{t("Back to dashboard")}</Link>
    </AuthFrame>
  );
}