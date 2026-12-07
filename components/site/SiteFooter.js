import Link from "next/link";
import { Logo } from "@/components/brand";
import { CLAIM, FOOTER, PROMO } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4 md:px-8">
        <div>
          <Logo href="/" />
          <p className="mt-3 text-sm leading-6 text-muted">{CLAIM}. Open source. {PROMO}</p>
        </div>
        {FOOTER.map((group) => (
          <div key={group.title}>
            <h2 className="text-sm font-semibold">{group.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link className="text-muted hover:text-ink" href={link.href}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted md:px-8">© {new Date().getFullYear()} Insightomat</p>
      </div>
    </footer>
  );
}
