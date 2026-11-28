import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/brand";
import { Shell } from "@/components/Shell";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }) {
  let ctx = null;
  try {
    ctx = await getSession();
  } catch (error) {
    const message = error?.message || "";
    return (
      <AuthFrame title="Brak połączenia">
        <p className="text-sm leading-6 text-muted">
          {message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")
            ? message
            : "Nie można połączyć z bazą. Sprawdź MONGODB_URI."}
        </p>
      </AuthFrame>
    );
  }
  if (!ctx) redirect("/logowanie");
  return (
    <Shell user={ctx.user} teams={ctx.teams} activeTeamId={ctx.teamId} aiEnabled={aiEnabled()}>
      {children}
    </Shell>
  );
}
