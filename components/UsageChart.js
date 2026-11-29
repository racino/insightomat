"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Icon } from "@/components/icons";
import { buttonClass } from "@/lib/styles";

const METRICS = [
  { id: "tokens", label: "Tokeny", icon: "sparkles" },
  { id: "surveysSent", label: "Wysłane ankiety", icon: "send" },
  { id: "emailsSent", label: "Wysłane e-maile", icon: "mail" },
  { id: "apiOperations", label: "Operacje API", icon: "external" },
];

function formatNumber(value) {
  return new Intl.NumberFormat("pl-PL").format(value || 0);
}

function Tip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-muted">{point.label}</p>
      <p className="font-medium">{formatNumber(point.value)}</p>
    </div>
  );
}

export function UsageChart({ days, limits }) {
  const [metric, setMetric] = useState("tokens");
  const current = METRICS.find((item) => item.id === metric) || METRICS[0];
  const items = (days || []).map((day) => ({
    axis: day.axis,
    label: day.label,
    value: day[current.id] || 0,
  }));
  const limit = limits?.[current.id] || 0;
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
              allowDecimals={false}
              width={80}
              domain={[0, (dataMax) => Math.max(Number(dataMax) || 0, limit)]}
              tick={{ fontSize: 12, fill: "#5c6d7a" }}
              tickFormatter={formatNumber}
            />
            <Tooltip content={<Tip />} />
            <ReferenceLine y={limit} stroke="#be123c" strokeDasharray="4 4" />
            <Bar dataKey="value" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted">Linia przerywana to limit dzienny: {formatNumber(limit)}.</p>
    </div>
  );
}
