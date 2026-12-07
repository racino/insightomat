import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthLanguageSwitch } from "@/components/AuthLanguageSwitch";
import { AuthFrame } from "@/components/brand";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { safeNextPath } from "@/lib/text";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Login") };
}

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const { t } = await translator();
  const nextPath = safeNextPath(typeof params.next === "string" ? params.next : "/surveys");
  let ctx = null;
  try {
    ctx = await getSession();
  } catch {
    ctx = null;
  }
  if (ctx) redirect(nextPath);
  return (
    <AuthFrame title={t("Log in")}>
      <AuthLanguageSwitch />
      <AuthForm mode="login" nextPath={nextPath} />
    </AuthFrame>
  );
}
