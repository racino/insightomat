"use client";

import { useT } from "@/components/locale";

export default function PanelError({ error }) {
  const { t } = useT();
  const message = error?.message || "";
  const text = message.includes("MONGODB_URI") || message.includes("AUTH_SECRET")
    ? message
    : t("Refresh the page or check the database connection.");
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-line bg-card p-6">
      <h1 className="text-lg font-semibold">{t("Something went wrong")}</h1>
      <p className="mt-2 text-sm text-muted">{text}</p>
    </div>
  );
}