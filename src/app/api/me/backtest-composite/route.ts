import { getSessionUser } from "@/lib/me/require-user";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { NextResponse, type NextRequest } from "next/server";

type SnapshotRow = {
  symbol: string;
  snapshot_date: string;
  composite_score: number | null;
  composite_grade: string | null;
  last_price: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Backtests the composite score against realized forward returns using accumulated
 * grade_snapshots (REVIEW.md Track 2 step 8 — "can't happen until snapshots have
 * accumulated some history, so this is necessarily the last step chronologically").
 * For each snapshot, finds the nearest later snapshot of the same symbol at least
 * `horizonDays` out and computes the realized return between them, then buckets by
 * letter grade at snapshot time. With a fresh deployment there's no history yet, so
 * this correctly reports insufficient data rather than fabricating a result.
 */
export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  }
  const { user, supabase } = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const horizonDays = Math.max(7, Math.min(365, Number(req.nextUrl.searchParams.get("horizonDays")) || 30));

  const { data, error } = await supabase
    .from("grade_snapshots")
    .select("symbol, snapshot_date, composite_score, composite_grade, last_price")
    .eq("user_id", user.id)
    .order("snapshot_date", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []) as SnapshotRow[];
  const bySymbol = new Map<string, SnapshotRow[]>();
  for (const r of rows) {
    if (!bySymbol.has(r.symbol)) bySymbol.set(r.symbol, []);
    bySymbol.get(r.symbol)!.push(r);
  }

  const buckets: Record<string, { returns: number[] }> = {
    A: { returns: [] },
    B: { returns: [] },
    C: { returns: [] },
    D: { returns: [] },
    F: { returns: [] },
  };

  for (const series of bySymbol.values()) {
    for (let i = 0; i < series.length; i++) {
      const start = series[i];
      if (start.composite_score == null || start.last_price == null || start.last_price <= 0) continue;
      const grade = start.composite_grade;
      if (!grade || !(grade in buckets)) continue;

      const startTime = Date.parse(start.snapshot_date);
      const targetTime = startTime + horizonDays * DAY_MS;

      let best: SnapshotRow | null = null;
      let bestDiff = Infinity;
      for (let j = i + 1; j < series.length; j++) {
        const candidate = series[j];
        if (candidate.last_price == null || candidate.last_price <= 0) continue;
        const t = Date.parse(candidate.snapshot_date);
        if (t < targetTime) continue;
        const diff = t - targetTime;
        if (diff > 5 * DAY_MS) break;
        if (diff < bestDiff) {
          bestDiff = diff;
          best = candidate;
        }
      }
      if (!best) continue;

      const realizedReturnPct = ((best.last_price! - start.last_price) / start.last_price) * 100;
      buckets[grade].returns.push(realizedReturnPct);
    }
  }

  const summary = Object.fromEntries(
    Object.entries(buckets).map(([grade, { returns }]) => [
      grade,
      {
        sampleSize: returns.length,
        avgReturnPct: returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : null,
      },
    ]),
  );

  const totalSamples = Object.values(summary).reduce((a, b) => a + b.sampleSize, 0);

  return NextResponse.json({
    horizonDays,
    buckets: summary,
    totalSamples,
    insufficientData: totalSamples < 20,
    note:
      totalSamples < 20
        ? "Not enough accumulated history yet — the cron job needs to run daily for a while before this backtest is meaningful."
        : null,
  });
}
