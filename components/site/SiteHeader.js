import Link from "next/link";
import { Logo } from "@/components/brand";
import { Icon } from "@/components/icons";
import { NAV } from "@/lib/site";
import { buttonClass } from "@/lib/styles";

function Actions({ signedIn }) {
  if (signedIn) {
    return (
      <Link className={buttonClass()} href="/surveys">
        <Icon name="arrow-right" />
        Open app
      </Link>
    );
  }
  return (
    <>
      <Link className={buttonClass("ghost")} href="/login">
        <Icon name="login" />
        Log in
      </Link>
      <Link className={buttonClass()} href="/register">
        <Icon name="arrow-right" />
        Start free
      </Link>
    </>
  );
}

export function SiteHeader({ signedIn }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Logo href="/" />
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-paper hover:text-ink">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 sm:flex">
          <Actions signedIn={signedIn} />
        </div>
        <details className="relative lg:hidden">
          <summary className={`${buttonClass("secondary")} list-none [&::-webkit-details-marker]:hidden`}>
            <Icon name="more" />
            Menu
          </summary>
          <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-line bg-card p-2 shadow-lg">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-paper">
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-line pt-2 sm:hidden">
              <Actions signedIn={signedIn} />
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
