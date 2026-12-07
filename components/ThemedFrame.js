import { resolveTheme } from "@/lib/theme";

export function ThemedFrame({ theme, children, embedded = false, footerLead = "You are responding. Create your own AI survey at" }) {
  const colors = resolveTheme(theme);
  return (
    <div
      className={embedded ? "rounded-2xl p-3 sm:p-4" : "min-h-screen px-4 py-8 sm:py-12"}
      style={{
        background: colors.background,
        color: colors.text,
        fontFamily: colors.font === "serif" ? "Georgia, 'Times New Roman', serif" : "inherit",
      }}
    >
      <div
        className="mx-auto w-full max-w-2xl rounded-2xl border p-5 shadow-sm sm:p-8"
        style={{ background: colors.card, borderColor: "color-mix(in srgb, currentColor 14%, transparent)" }}
      >
        {children}
      </div>
      <footer className="mx-auto mt-4 max-w-2xl px-2 text-center text-xs opacity-60">
        {footerLead}{" "}
        <a href="https://insightomat.com" target="_blank" rel="noreferrer" className="underline">
          insightomat.com
        </a>
      </footer>
    </div>
  );
}
