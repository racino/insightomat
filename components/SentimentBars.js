"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/components/locale";
import { formatSentiment } from "@/lib/recording";

export default function SentimentBars({ items }) {
  const { t } = useT();
  if (!items?.length) return null;
  const data = items.map((item) => ({
    ...item,
    label: `${item.label}: ${formatSentiment(item.score)}`,
  }));
  return (
    <div className="mt-4">
      <div style={{ height: Math.max(160, data.length * 52) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
            <XAxis type="number" domain={[-1, 1]} ticks={[-1, -0.5, 0, 0.5, 1]} tick={{ fontSize: 12, fill: "#5c6d7a" }} />
            <YAxis type="category" dataKey="label" width={188} tick={{ fontSize: 12, fill: "#14212b" }} />
            <ReferenceLine x={0} stroke="#c5d0d8" />
            <Tooltip formatter={(value) => formatSentiment(value)} />
            <Bar dataKey="score" radius={4} barSize={18}>
              {data.map((item) => (
                <Cell key={item.id || item.label} fill={item.score < 0 ? "#e11d48" : "var(--color-accent)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted">{t("Sentiment from -1 to 1. Average only from recordings where the topic appeared.")}</p>
    </div>
  );
}
