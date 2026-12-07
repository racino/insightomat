import Link from "next/link";
import { Logo } from "@/components/brand";
import { CLAIM, COMPANY, FOOTER, PROMO } from "@/lib/site";

function FooterLink({ href, className, children }) {
  if (href.startsWith("http")) {
    return (
      <a className={className} href={href} target="_blank" rel="noopener">
        {children}
      </a>
    );
  }
  return (
    <Link className={className} href={href}>
      {children}
    </Link>
  );
}

function ByCompany() {
  return (
    <>
      Insightomat by{" "}
      <FooterLink className="font-medium text-accent hover:underline" href={COMPANY.url}>
        {COMPANY.name}
      </FooterLink>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4 md:px-8">
        <div>
          <Logo href="/" />
          <p className="mt-3 text-sm leading-6 text-muted">{CLAIM}. Open source. {PROMO}</p>
          <p className="mt-3 text-sm text-muted">
            <ByCompany />
          </p>
        </div>
        {FOOTER.map((group) => (
          <div key={group.title}>
            <h2 className="text-sm font-semibold">{group.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {group.links.map((link) => (
                <li key={link.href}>
                  <FooterLink className="text-muted hover:text-ink" href={link.href}>
                    {link.label}
                  </FooterLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-muted md:px-8">
          © {new Date().getFullYear()} <ByCompany />
        </p>
      </div>
    </footer>
  );
}
