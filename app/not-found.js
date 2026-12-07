import Link from "next/link";
import { AuthFrame } from "@/components/brand";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/lib/styles";
import { translator } from "@/lib/locale/server";

export default async function NotFound() {
  const { t } = await translator();
  return (
    <AuthFrame title={t("Page not found")}>
      <p className="text-sm text-muted">{t("This address does not lead to a survey or the panel.")}</p>
      <Link className={`${buttonClass()} mt-4`} href="/surveys"><Icon name="arrow-left" />{t("Back to dashboard")}</Link>
    </AuthFrame>
  );
}