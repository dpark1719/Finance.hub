"use client";

import { useEffect, useState } from "react";

type FearGreedSnapshot = {
  score: number | null;
  label: string | null;
  source: string;
  error?: string;
  asOf?: string;
};

/** Market-wide sentiment gauge, relocated here from the per-stock report (REVIEW.md:
 * identical on every ticker, so it belongs on the dashboard, not a single-stock card). */
export function FearGreedWidget() {
  const [data, setData] = useState<FearGreedSnapshot | null>(null);

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/fear-greed")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setData({ score: null, label: null, source: "Fear & Greed Index", error: "unavailable" });
      });
    return () => {
      cancelled = true;
    };
  }, [retry]);

  const score = data?.score ?? null;
  const zoneColor =
    score == null
      ? "text-slate-500 dark:text-zinc-500"
      : score <= 25
        ? "text-red-600 dark:text-red-400"
        : score >= 75
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-amber-600 dark:text-amber-400";

  return (
    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-950/40 p-5">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Crypto Fear &amp; Greed</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
        Bitcoin sentiment from Alternative.me. Excluded from equity ratings.
      </p>
      <div className="mt-3 flex items-baseline gap-2">
        <span className={`font-mono text-3xl font-semibold ${zoneColor}`}>
          {score == null ? "—" : Math.round(score)}
        </span>
        {data?.label && (
          <span className="text-sm font-medium text-slate-600 dark:text-zinc-400">{data.label}</span>
        )}
      </div>
      {data?.asOf && <p className="mt-2 text-xs text-slate-500">Updated {data.asOf.slice(0,10)} UTC</p>}
      {data?.error && !data.label && (
        <div className="mt-2 text-xs text-slate-500 dark:text-zinc-500">{data.error} <button className="underline" onClick={() => {setData(null);setRetry(x=>x+1);}}>Retry</button></div>
      )}
      {!data && <p className="text-xs text-slate-500">Loading sentiment…</p>}
    </div>
  );
}
