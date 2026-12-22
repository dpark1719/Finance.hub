"use client";

import { useEffect, useState } from "react";

type SnapshotRow = {
  snapshot_date: string;
  composite_score: number | null;
  composite_grade: string | null;
  last_price: number | null;
};

/** Trend view of past daily grade snapshots (REVIEW.md Track 2 step 7) — renders nothing
 * until the cron job has accumulated at least a couple of days of history for this symbol. */
export function GradeHistoryPanel({ symbol, signedIn }: { symbol: string; signedIn: boolean }) {
  const [snapshots, setSnapshots] = useState<SnapshotRow[] | null>(null);

  useEffect(() => {
    if (!signedIn || !symbol) {
      setSnapshots(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/me/grade-history?symbol=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : { snapshots: [] }))
      .then((d) => {
        if (!cancelled) setSnapshots(d.snapshots ?? []);
      })
      .catch(() => {
        if (!cancelled) setSnapshots([]);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, signedIn]);

  if (!signedIn || !snapshots || snapshots.length < 2) return null;

  const first = snapshots[0];
  const last = snapshots[snapshots.length - 1];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Grade history</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
        {snapshots.length} daily snapshots, {first.snapshot_date} → {last.snapshot_date}
      </p>
      <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
        {snapshots.map((s) => (
          <div
            key={s.snapshot_date}
            title={`${s.snapshot_date}: ${s.composite_grade ?? "—"} (${s.composite_score ?? "—"})`}
            className="flex shrink-0 flex-col items-center gap-0.5 rounded-md border border-slate-200 dark:border-zinc-800 px-2 py-1"
          >
            <span className="font-mono text-xs font-semibold text-slate-800 dark:text-zinc-100">
              {s.composite_grade ?? "—"}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-zinc-500">
              {s.snapshot_date.slice(5)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
