"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/components/locale";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/lib/styles";

function formatNumber(value, metric, locale) {
  const tag = locale === "pl" ? "pl-PL" : "en-GB";
  const digits = metric === "storageMb" ? 3 : 0;
  return new Intl.NumberFormat(tag, { maximumFractionDigits: digits }).format(value || 0);
}

function Tip({ active, payload, metric, locale }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const suffix = metric === "storageMb" ? " MB" : "";
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-muted">{point.label}</p>
      <p className="font-medium">{formatNumber(point.value, metric, locale)}{suffix}</p>
    </div>
  );
}

export function UsageChart({ days, limits }) {
  const { t, locale } = useT();
  const METRICS = useMemo(() => [
    { id: "tokens", label: t("Tokens"), icon: "sparkles" },
    { id: "surveysSent", label: t("Surveys sent"), icon: "send" },
    { id: "emailsSent", label: t("Emails sent"), icon: "mail" },
    { id: "apiOperations", label: t("API operations"), icon: "external" },
    { id: "storageMb", label: t("Storage"), icon: "storage" },
  ], [t]);
  const [metric, setMetric] = useState("tokens");
  const current = METRICS.find((item) => item.id === metric) || METRICS[0];
  const items = (days || []).map((day) => ({
    axis: day.axis,
    label: day.label,
    value: day[current.id] || 0,
  }));
  const limit = limits?.[current.id] || 0;
  const storage = current.id === "storageMb";
  const tickInterval = items.length > 24 ? Math.floor(items.length / 12) : 0;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {METRICS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === current.id}
            className={buttonClass(item.id === current.id ? "primary" : "secondary")}
            onClick={() => setMetric(item.id)}
          >
            <Icon name={item.icon} />
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={items} margin={{ top: 8, right: 8, left: 8, bottom: 24 }}>
            <CartesianGrid vertical={false} stroke="#e3e9ed" />
            <XAxis dataKey="axis" interval={tickInterval} tick={{ fontSize: 12, fill: "#5c6d7a" }} />
            <YAxis
              allowDecimals={storage}
              width={80}
              domain={[0, (dataMax) => Math.max(Number(dataMax) || 0, limit)]}
              tick={{ fontSize: 12, fill: "#5c6d7a" }}
              tickFormatter={(value) => formatNumber(value, current.id, locale)}
            />
            <Tooltip content={<Tip metric={current.id} locale={locale} />} />
            <ReferenceLine y={limit} stroke="#be123c" strokeDasharray="4 4" />
            <Bar dataKey="value" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted">
        {storage
          ? t("Dotted line is the daily limit: {value} MB", { value: formatNumber(limit, current.id, locale) })
          : t("Dotted line is the daily limit: {value}", { value: formatNumber(limit, current.id, locale) })}
      </p>
    </div>
  );
}