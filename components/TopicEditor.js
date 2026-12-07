"use client";

import { Button } from "@/components/ui";
import { useT } from "@/components/locale";
import { fieldClass } from "@/lib/styles";

export function TopicEditor({ topics, disabled, onChange }) {
  const { t } = useT();
  const list = Array.isArray(topics) ? topics : [];
  return (
    <div className="space-y-2">
      {list.map((topic) => (
        <div key={topic.id} className="space-y-2 rounded-xl bg-paper p-3">
          <input
            className={fieldClass}
            disabled={disabled}
            maxLength={80}
            placeholder={t("Customer service")}
            value={topic.name}
            onChange={(event) => onChange(list.map((item) => (item.id === topic.id ? { ...item, name: event.target.value } : item)))}
          />
          <textarea
            className={fieldClass}
            rows={2}
            disabled={disabled}
            maxLength={400}
            placeholder={t("How the customer rates contact with staff")}
            value={topic.description || ""}
            onChange={(event) => onChange(list.map((item) => (item.id === topic.id ? { ...item, description: event.target.value } : item)))}
          />
          {disabled ? null : (
            <Button variant="danger" icon="trash" onClick={() => onChange(list.filter((item) => item.id !== topic.id))}>
              {t("Remove topic")}
            </Button>
          )}
        </div>
      ))}
      {disabled || list.length >= 8 ? null : (
        <Button variant="ghost" icon="plus" onClick={() => onChange([...list, { id: crypto.randomUUID(), name: "", description: "" }])}>
          {t("Add topic")}
        </Button>
      )}
    </div>
  );
}