"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";

export type HistoryPoint = { date: string; rate: number };
export type DecisionEvent = { date: string; from: number; to: number };

const LINE_COLORS = ["#3b82f6", "#f59e0b", "#22c55e", "#a78bfa"];

/** Merges N series (possibly different date sets) into one row-per-date array so
 * Recharts can plot them on a shared X axis: { date, seriesA: n, seriesB: n, ... }. */
function mergeSeries(
  series: { key: string; points: HistoryPoint[] }[],
): Record<string, number | string>[] {
  const byDate = new Map<string, Record<string, number | string>>();
  for (const s of series) {
    for (const p of s.points) {
      const row = byDate.get(p.date) ?? { date: p.date };
      row[s.key] = p.rate;
      byDate.set(p.date, row);
    }
  }
  return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function ChartTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-300 dark:border-zinc-600 bg-slate-50 dark:bg-zinc-950/95 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
      <p className="font-mono text-slate-500 dark:text-zinc-500">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey as string} className="mt-1 flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-slate-600 dark:text-zinc-400">{p.name}</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-white">
            {typeof p.value === "number" ? p.value.toFixed(2) : "—"}%
          </span>
        </p>
      ))}
    </div>
  );
}

/**
 * Multi-series rate/yield chart with a cursor-following tooltip (Recharts' default
 * hover behavior) and optional decision-point markers (dots on dates the series
 * actually changed value — derived from data, not a hand-maintained calendar).
 */
export function RateHistoryChart({
  series,
  events,
  height = 260,
}: {
  series: { key: string; label: string; points: HistoryPoint[] }[];
  events?: DecisionEvent[];
  height?: number;
}) {
  const data = mergeSeries(series);
  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-100/60 dark:bg-zinc-950/40 text-sm text-slate-500 dark:text-zinc-500"
        style={{ height }}
      >
        No history available.
      </div>
    );
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
          <XAxis
            dataKey="date"
            stroke="#71717a"
            tick={{ fill: "#a1a1aa", fontSize: 11 }}
            minTickGap={24}
            interval="preserveStartEnd"
          />
          <YAxis
            stroke="#71717a"
            tick={{ fill: "#a1a1aa", fontSize: 10 }}
            width={44}
            domain={["auto", "auto"]}
            tickFormatter={(v) => `${Number(v).toFixed(1)}%`}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ stroke: "#71717a", strokeDasharray: "3 3" }}
          />
          {series.length > 1 && (
            <Legend
              wrapperStyle={{ fontSize: 11, color: "#a1a1aa" }}
              formatter={(value) => <span className="text-slate-600 dark:text-zinc-400">{value}</span>}
            />
          )}
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={LINE_COLORS[i % LINE_COLORS.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
          {events?.map((e) => (
            <ReferenceDot
              key={e.date}
              x={e.date.slice(0, 7)}
              y={e.to}
              r={4}
              fill={e.to > e.from ? "#ef4444" : "#22c55e"}
              stroke="#09090b"
              strokeWidth={1}
              isFront
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
