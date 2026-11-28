export const fieldClass =
  "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-accent";

const variants = {
  primary: "bg-accent text-white hover:bg-accent-dark",
  secondary: "border border-line bg-card text-ink hover:bg-paper",
  ghost: "text-muted hover:bg-paper",
  danger: "text-rose-700 hover:bg-rose-50",
};

export function buttonClass(variant = "primary", extra = "") {
  return `inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant] || variants.primary} ${extra}`;
}

export function noticeClass(tone = "info") {
  const tones = {
    error: "border-rose-200 bg-rose-50 text-rose-800",
    info: "border-line bg-accent-soft text-ink",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  };
  return `rounded-xl border px-3 py-2 text-sm ${tones[tone] || tones.info}`;
}

export const cardClass = "rounded-2xl border border-line bg-card p-5";
