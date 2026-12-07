import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { getSession } from "@/lib/auth";
import { CLAIM } from "@/lib/site";

export const metadata = {
  description: `${CLAIM}. Open source, self-hosted or cloud. Every feature free, forever.`,
};

export default async function SiteLayout({ children }) {
  let signedIn = false;
  try {
    signedIn = Boolean(await getSession());
  } catch {
    signedIn = false;
  }
  return (
    <div lang="en" className="flex min-h-screen flex-col">
      <SiteHeader signedIn={signedIn} />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
