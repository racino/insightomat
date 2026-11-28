"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function Bars({ items, caption }) {
  if (!items?.length) return null;
  return (
    <div className="mt-4">
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={items} margin={{ top: 8, right: 8, left: 0, bottom: 48 }}>
            <CartesianGrid vertical={false} stroke="#e3e9ed" />
            <XAxis dataKey="label" interval={0} angle={-25} textAnchor="end" height={70} tick={{ fontSize: 12, fill: "#5c6d7a" }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#5c6d7a" }} />
            <Tooltip />
            <Bar dataKey="value" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted">{caption}</p>
    </div>
  );
}
