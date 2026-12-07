import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/brand";
import { Shell } from "@/components/Shell";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { tokenLimitText, tokenQuota } from "@/lib/usage";
import { translator } from "@/lib/locale/server";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }) {
  const { t, locale } = await translator();
  let ctx = null;
  try {
    ctx = await getSession();
  } catch (error) {
    const message = error?.message || "";
    return (
      <AuthFrame title={t("Waiting for connection")}>
        <p className="text-sm leading-6 text-muted">
          {message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")
            ? message
            : t("Could not connect to the database. Check MONGODB_URI.")}
        </p>
      </AuthFrame>
    );
  }
  if (!ctx) redirect("/login");
  const quota = await tokenQuota(ctx.teamId);
  return (
    <Shell
      user={ctx.user}
      teams={ctx.teams}
      activeTeamId={ctx.teamId}
      aiEnabled={aiEnabled()}
      tokenLimitMessage={quota.reached ? tokenLimitText(locale) : ""}
    >
      {children}
    </Shell>
  );
}