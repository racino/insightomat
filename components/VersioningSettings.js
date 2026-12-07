"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/locale";
import { useServerSync } from "@/components/sync";
import { api, Notice } from "@/components/ui";

export function VersioningSettings({ canWrite, surveys }) {
  const router = useRouter();
  const { t } = useT();
  const [items, setItems] = useState(surveys);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  useServerSync(JSON.stringify(surveys), () => setItems(surveys));

  async function toggle(id, versioning) {
    const previous = items;
    setItems(items.map((item) => (item.id === id ? { ...item, versioning } : item)));
    setPending(id);
    setError("");
    try {
      await api(`/api/surveys/${id}/versioning`, { method: "PATCH", body: { versioning } });
      router.refresh();
    } catch (err) {
      setItems(previous);
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-card">
      {error ? (
        <div className="px-5 pt-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      {items.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{t("No surveys yet.")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="px-5 py-4">
              <p className="font-medium">{item.title}</p>
              <label className="mt-2 flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={!item.versioning}
                  disabled={(item.canWrite ?? canWrite) === false || pending !== ""}
                  onChange={(event) => toggle(item.id, !event.target.checked)}
                />
                <span>{t("Automatically save changes without versioning")}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}