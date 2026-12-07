"use client";

import { useT } from "@/components/locale";

export function AttributeTags({ keys }) {
  const { t } = useT();
  if (!keys?.length) return null;
  const shown = keys.slice(0, 12);
  return (
    <p className="text-xs text-muted">
      {t("Contact tags: {list}", { list: `${shown.map((key) => `{{${key}}}`).join(", ")}${keys.length > shown.length ? "…" : ""}` })}
    </p>
  );
}