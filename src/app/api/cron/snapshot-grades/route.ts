import { GRADE_METHOD } from "@/lib/grade-backtest";
import { buildStockReport } from "@/lib/report-builder";
import { createServiceClient, isServiceClientConfigured } from "@/lib/supabase/service";
import { NextResponse, type NextRequest } from "next/server";

/** Iterates every watchlist symbol across all users once a day and writes a compact
 * grade snapshot per (user, symbol). Triggered by Vercel Cron (see vercel.json) or
 * manually with the CRON_SECRET bearer token. REVIEW.md Track 2 step 7. */
export const maxDuration = 300;
export const runtime = "nodejs";

const CONCURRENCY = 6;

async function poolMap<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (true) {
      const i = cursor++;
      if (i >= items.length) return;
      results[i] = await mapper(items[i]);
    }
  }
  const n = Math.min(Math.max(1, concurrency), Math.max(1, items.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isServiceClientConfigured()) {
    return NextResponse.json({ error: "Supabase service role not configured" }, { status: 503 });
  }

  const supabase = createServiceClient();

  const { data: rows, error } = await supabase
    .from("watchlist_symbols")
    .select("symbol, watchlists!inner(user_id)");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  type Row = { symbol: string; watchlists: { user_id: string } | { user_id: string }[] };
  const rawPairs = (rows as unknown as Row[]).flatMap((r) => {
    const wl = Array.isArray(r.watchlists) ? r.watchlists[0] : r.watchlists;
    if (!wl?.user_id) return [];
    return [{ symbol: r.symbol.trim().toUpperCase(), userId: wl.user_id }];
  });

  const pairs = [...new Map(rawPairs.map(p=>[p.userId+":"+p.symbol,p])).values()];
  const uniqueSymbols = [...new Set(pairs.map((p) => p.symbol))];

  const reports = await poolMap(uniqueSymbols, CONCURRENCY, async (symbol) => {
    try {
      const report = await buildStockReport(symbol);
      return { symbol, report };
    } catch {
      return { symbol, report: null };
    }
  });
  const reportBySymbol = new Map(reports.map((r) => [r.symbol, r.report]));

  const snapshotDate = new Date().toISOString().slice(0, 10);
  const snapshotRows = pairs.flatMap(({ symbol, userId }) => {
    const report = reportBySymbol.get(symbol);
    if (!report || report.lastPrice == null || !Number.isFinite(report.lastPrice) || report.lastPrice <= 0) return [];
    const metrics = Object.fromEntries(
      report.metrics.map((m) => [m.id, { grade: m.grade, score: m.score ?? null }]),
    );
    return [
      {
        user_id: userId,
        symbol,
        snapshot_date: snapshotDate,
        composite_score: report.composite?.score ?? null,
        composite_grade: report.composite?.grade ?? null,
        last_price: report.lastPrice,
        metrics: {...metrics, _methodology:GRADE_METHOD},
      },
    ];
  });

  if (pairs.length && !snapshotRows.length) return NextResponse.json({ok:false,error:"No reports available"},{status:502});
  if (snapshotRows.length === 0) {
    return NextResponse.json({ ok: true, symbolsProcessed: 0, snapshotsWritten: 0 });
  }

  const { error: upsertError } = await supabase
    .from("grade_snapshots")
    .upsert(snapshotRows, { onConflict: "user_id,symbol,snapshot_date" });

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    symbolsProcessed: uniqueSymbols.length,
    snapshotsWritten: snapshotRows.length,
  });
}
