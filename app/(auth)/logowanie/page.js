import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthFrame } from "@/components/brand";
import { getSession } from "@/lib/auth";
import { safeNextPath } from "@/lib/text";

export const metadata = { title: "Logowanie" };

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const nextPath = safeNextPath(typeof params.next === "string" ? params.next : "/");
  let ctx = null;
  try {
    ctx = await getSession();
  } catch {
    ctx = null;
  }
  if (ctx) redirect(nextPath);
  return (
    <AuthFrame title="Zaloguj się">
      <AuthForm mode="login" nextPath={nextPath} />
    </AuthFrame>
  );
}
