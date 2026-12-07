"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/components/locale";
import { formatDelta, formatMetric } from "@/lib/dashboardQuery";

const SERIES = ["var(--color-accent)", "#0f766e", "#b45309", "#6d28d9", "#be123c", "#0369a1", "#4d7c0f", "#9f1239", "#57534e"];

function short(label) {
  const text = String(label || "");
  return text.length > 28 ? `${text.slice(0, 27)}…` : text;
}

const TICK = { fontSize: 12, fill: "#5c6d7a" };

function Tip({ active, payload, unit }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload || {};
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-sm">
      <p className="text-muted">{point.label || point.name}</p>
      {payload.map((item) => (
        <p key={`${item.dataKey}-${item.name}`} className="font-medium">
          {item.name && item.name !== "value" ? `${item.name}: ` : ""}
          {formatMetric(item.value, unit)}
        </p>
      ))}
    </div>
  );
}

function EmptyNote({ children }) {
  return <p className="py-8 text-center text-sm text-muted">{children}</p>;
}

function deltaTone(unit, diff) {
  if (!diff) return "text-muted";
  const good = unit === "seconds" ? diff < 0 : diff > 0;
  return good ? "text-emerald-700" : "text-rose-700";
}

function chartUnit(viz, result) {
  if (viz === "stackedBar") return "count";
  if (viz === "donut") return "count";
  if ((viz === "bar" || viz === "barHorizontal" || viz === "table") && result.breakdown === "none" && (result.measure === "distribution" || result.measure === "nps")) {
    return result.measure === "nps" ? "count" : "count";
  }
  if (viz === "sentiment") return "score";
  return result.unit;
}

function donutItems(items, otherLabel) {
  const rows = [...(items || [])].filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  if (rows.length <= 8) return rows;
  const rest = rows.slice(8).reduce((sum, item) => sum + item.value, 0);
  return [...rows.slice(0, 8), { id: "__rest", label: otherLabel, value: rest }];
}

function stackedRows(stacked) {
  return (stacked?.categories || []).map((category, index) => {
    const row = { label: category.label };
    for (const series of stacked.series || []) row[series.id] = series.values?.[index] || 0;
    return row;
  });
}

function valueHeading(unit, t) {
  if (unit === "seconds") return t("Average time");
  if (unit === "nps") return t("NPS score");
  if (unit === "score") return t("Score");
  if (unit === "number") return t("Average");
  return t("Response count");
}

function Trend({ data, unit, area = false, valueLabel, emptyLabel }) {
  const points = data || [];
  if (!points.length) return <EmptyNote>{emptyLabel}</EmptyNote>;
  const interval = points.length > 12 ? Math.floor(points.length / 8) : 0;
  const Chart = area ? AreaChart : LineChart;
  const Mark = area ? Area : Line;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <Chart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="#e3e9ed" />
          <XAxis dataKey="label" interval={interval} tick={TICK} />
          <YAxis tick={TICK} width={48} domain={unit === "score" ? [-1, 1] : unit === "nps" ? [-100, 100] : ["auto", "auto"]} />
          <Tooltip content={<Tip unit={unit} />} />
          <Mark type="monotone" dataKey="value" name={valueLabel} stroke="var(--color-accent)" fill="var(--color-accent)" fillOpacity={area ? 0.16 : 1} strokeWidth={2} dot={false} connectNulls={false} />
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

function Columns({ items, unit, horizontal = false, valueLabel, emptyLabel }) {
  const data = (items || []).filter((item) => item.value != null);
  if (!data.length) return <EmptyNote>{emptyLabel}</EmptyNote>;
  const height = horizontal ? Math.min(560, Math.max(180, data.length * 36)) : 256;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 8, left: horizontal ? 8 : 0, bottom: horizontal ? 8 : 24 }}>
          <CartesianGrid vertical={horizontal} horizontal={!horizontal} stroke="#e3e9ed" />
          <XAxis type={horizontal ? "number" : "category"} dataKey={horizontal ? undefined : "label"} interval={horizontal ? undefined : 0} tick={TICK} tickFormatter={horizontal ? undefined : short} angle={!horizontal && data.length > 6 ? -25 : 0} textAnchor={!horizontal && data.length > 6 ? "end" : "middle"} height={horizontal ? 30 : data.length > 6 ? 70 : 30} domain={horizontal ? (unit === "score" ? [-1, 1] : unit === "nps" ? [-100, 100] : ["auto", "auto"]) : undefined} />
          <YAxis type={horizontal ? "category" : "number"} dataKey={horizontal ? "label" : undefined} width={horizontal ? 128 : 48} tick={TICK} tickFormatter={horizontal ? short : undefined} allowDecimals={unit === "count" ? false : undefined} domain={horizontal ? undefined : (unit === "score" ? [-1, 1] : unit === "nps" ? [-100, 100] : ["auto", "auto"])} />
          {unit === "score" ? <ReferenceLine {...(horizontal ? { x: 0 } : { y: 0 })} stroke="#c5d0d8" /> : null}
          <Tooltip content={<Tip unit={unit} />} />
          <Bar dataKey="value" name={valueLabel} fill="var(--color-accent)" radius={4} barSize={horizontal ? 16 : undefined} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Stacked({ stacked, emptyLabel }) {
  const data = stackedRows(stacked);
  if (!data.length) return <EmptyNote>{emptyLabel}</EmptyNote>;
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="#e3e9ed" />
          <XAxis dataKey="label" tick={TICK} tickFormatter={short} interval={0} angle={data.length > 6 ? -25 : 0} textAnchor={data.length > 6 ? "end" : "middle"} height={data.length > 6 ? 70 : 30} />
          <YAxis tick={TICK} width={40} allowDecimals={false} />
          <Tooltip content={<Tip unit="count" />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {(stacked.series || []).map((series, index) => (
            <Bar key={series.id} dataKey={series.id} name={series.label} stackId="stack" fill={SERIES[index % SERIES.length]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Donut({ items, otherLabel, emptyLabel }) {
  const data = donutItems(items, otherLabel);
  if (!data.length) return <EmptyNote>{emptyLabel}</EmptyNote>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="label" innerRadius={58} outerRadius={84} paddingAngle={2} stroke="none">
            {data.map((item, index) => (
              <Cell key={item.id || item.label} fill={SERIES[index % SERIES.length]} />
            ))}
          </Pie>
          <Tooltip content={<Tip unit="count" />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

function DataTable({ result, unit, locale, t, emptyLabel }) {
  const shareFormat = new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { maximumFractionDigits: 1 });
  if (result.stacked?.categories?.length && result.stacked?.series?.length && result.viz !== "table-simple") {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-2 pr-3 font-medium">{t("Category")}</th>
              {result.stacked.series.map((series) => (
                <th key={series.id} className="py-2 pr-3 text-right font-medium">{series.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.stacked.categories.map((category, index) => (
              <tr key={category.id} className="border-t border-line">
                <td className="py-2 pr-3">{category.label}</td>
                {result.stacked.series.map((series) => (
                  <td key={series.id} className="py-2 pr-3 text-right tabular-nums">{formatMetric(series.values?.[index] || 0, "count")}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const rows = result.items || [];
  if (!rows.length) return <EmptyNote>{emptyLabel}</EmptyNote>;
  const shares = rows.some((item) => item.share != null);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr>
            <th className="py-2 pr-3 font-medium">{t("Category")}</th>
            <th className="py-2 pr-3 text-right font-medium">{valueHeading(unit, t)}</th>
            {shares ? <th className="py-2 text-right font-medium">{t("Share of answers")}</th> : <th className="py-2 text-right font-medium">{t("Answers")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.id || item.label} className="border-t border-line">
              <td className="py-2 pr-3">{item.label}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{formatMetric(item.value, unit)}</td>
              <td className="py-2 text-right tabular-nums">{shares ? `${shareFormat.format(item.share || 0)}%` : formatMetric(item.count, "count")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NpsChart({ result, t, emptyLabel }) {
  const nps = result.nps;
  if (!nps?.total) return <EmptyNote>{emptyLabel}</EmptyNote>;
  const parts = [
    { label: t("Detractors"), value: nps.detractors, className: "bg-rose-600" },
    { label: t("Neutral"), value: nps.passives, className: "bg-stone-300" },
    { label: t("Promoters"), value: nps.promoters, className: "bg-accent" },
  ];
  return (
    <div>
      <p className="text-4xl font-semibold tabular-nums">{formatMetric(nps.score, "nps")}</p>
      <p className="mt-1 text-xs text-muted">{t("NPS from {count} responses", { count: formatMetric(nps.total, "count") })}</p>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-paper">
        {parts.map((part) => (
          <div key={part.label} className={part.className} style={{ width: `${(part.value / nps.total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {parts.map((part) => (
          <p key={part.label} className="text-sm">
            <span className="text-muted">{part.label}</span>
            <span className="mt-0.5 block font-medium tabular-nums">
              {formatMetric(part.value, "count")} · {Math.round((part.value / nps.total) * 100)}%
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}

function SentimentChart({ items, sentimentLabel, emptyLabel }) {
  const data = (items || []).filter((item) => item.value != null);
  if (!data.length) return <EmptyNote>{emptyLabel}</EmptyNote>;
  return (
    <div style={{ height: Math.max(160, data.length * 48) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
          <XAxis type="number" domain={[-1, 1]} ticks={[-1, -0.5, 0, 0.5, 1]} tick={TICK} />
          <YAxis type="category" dataKey="label" width={140} tick={{ fontSize: 12, fill: "#14212b" }} tickFormatter={short} />
          <ReferenceLine x={0} stroke="#c5d0d8" />
          <Tooltip content={<Tip unit="score" />} />
          <Bar dataKey="value" name={sentimentLabel} radius={4} barSize={16}>
            {data.map((item) => (
              <Cell key={item.id || item.label} fill={item.value < 0 ? "#e11d48" : "var(--color-accent)"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Kpi({ result, t, locale }) {
  const delta = formatDelta(result.total, result.previous, result.unit, locale);
  const spark = (result.sparkline || []).filter((point) => point.value != null);
  return (
    <div>
      <p className="text-4xl font-semibold tabular-nums">{formatMetric(result.total, result.unit, locale)}</p>
      {delta ? <p className={`mt-1 text-sm font-medium ${deltaTone(result.unit, delta.diff)}`}>{delta.text} {t("vs previous period")}</p> : <p className="mt-1 text-sm text-muted">{t("No previous period to compare")}</p>}
      {spark.length > 1 ? (
        <div className="mt-3 h-14">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={result.sparkline} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <Area type="monotone" dataKey="value" stroke="var(--color-accent)" fill="var(--color-accent)" fillOpacity={0.16} strokeWidth={2} dot={false} connectNulls={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </div>
  );
}

export function DashboardChart({ viz, result }) {
  const { t, locale } = useT();
  const emptyLabel = t("No data in this range");
  const valueLabel = t("Value");
  const sentimentLabel = t("Sentiment");
  if (!result || result.empty) return <EmptyNote>{result?.warning || emptyLabel}</EmptyNote>;
  const unit = chartUnit(viz, result);
  const trend = result.breakdown === "time" ? result.items : result.sparkline;
  let body = null;
  if (viz === "kpi") body = <Kpi result={result} t={t} locale={locale} />;
  else if (viz === "line") body = <Trend data={trend} unit={result.unit} valueLabel={valueLabel} emptyLabel={emptyLabel} />;
  else if (viz === "area") body = <Trend data={trend} unit={result.unit} area valueLabel={valueLabel} emptyLabel={emptyLabel} />;
  else if (viz === "bar") body = <Columns items={result.breakdown === "time" ? result.items : result.items} unit={unit} valueLabel={valueLabel} emptyLabel={emptyLabel} />;
  else if (viz === "barHorizontal") body = <Columns items={result.items} unit={unit} horizontal valueLabel={valueLabel} emptyLabel={emptyLabel} />;
  else if (viz === "stackedBar") body = <Stacked stacked={result.stacked} emptyLabel={emptyLabel} />;
  else if (viz === "donut") body = <Donut items={result.items} otherLabel={t("Other")} emptyLabel={emptyLabel} />;
  else if (viz === "table") body = <DataTable result={result} unit={unit} locale={locale} t={t} emptyLabel={emptyLabel} />;
  else if (viz === "nps") body = <NpsChart result={result} t={t} emptyLabel={emptyLabel} />;
  else if (viz === "sentiment") body = <SentimentChart items={result.items} sentimentLabel={sentimentLabel} emptyLabel={emptyLabel} />;
  else body = <Columns items={result.items} unit={unit} valueLabel={valueLabel} emptyLabel={emptyLabel} />;
  return (
    <div>
      {result.warning ? <p className="mb-3 text-sm text-rose-700">{result.warning}</p> : null}
      {body}
      <p className="mt-3 text-xs text-muted">
        {result.caption}
        {result.multi ? t("Multi-select answers may count more than once.") : ""}
      </p>
    </div>
  );
}