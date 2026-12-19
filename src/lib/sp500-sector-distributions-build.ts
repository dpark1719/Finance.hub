import { SP500_GICS, SP500_TICKERS } from "@/lib/sp500-lookup.generated";
import { fetchYahooFinnhubFallback } from "@/lib/yahoo";
import { num } from "@/lib/finnhub";
import { transformForRanking, type SectorDistributions, type SectorMetricKey } from "@/lib/sector-grading";

const CONCURRENCY = 24;
const METRICS: SectorMetricKey[] = ["pe", "peg", "de", "roe", "operatingMargin", "evEbitda", "netDebtEbitda"];

async function poolMap<T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (true) {
      const i = cursor++;
      if (i >= items.length) return;
      results[i] = await mapper(items[i], i);
    }
  }
  const n = Math.min(Math.max(1, concurrency), Math.max(1, items.length));
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

type SymbolMetrics = {
  symbol: string;
  sector: string | null;
  pe: number | null;
  peg: number | null;
  de: number | null;
  roe: number | null;
  operatingMargin: number | null;
  evEbitda: number | null;
  netDebtEbitda: number | null;
};

const EMPTY_METRICS = {
  pe: null,
  peg: null,
  de: null,
  roe: null,
  operatingMargin: null,
  evEbitda: null,
  netDebtEbitda: null,
} as const;

/** Same extraction logic as report-builder.ts's Yahoo-fallback path — kept in one
 * small helper so the batch build and the single-stock route stay consistent. */
async function fetchOneSymbol(symbol: string): Promise<SymbolMetrics> {
  const gics = SP500_GICS[symbol];
  try {
    const fb = await fetchYahooFinnhubFallback(symbol);
    const bag = fb.metricBag;
    const pe = num(bag, ["peTTM"]);
    const peg = num(bag, ["pegRatioTTM", "pegTTM"]);
    const de = num(bag, ["debtEquityTTM", "longTermDebt/equityQuarterly"]);
    let roe = num(bag, ["roeTTM"]);
    if (roe != null && roe <= 2) roe = roe * 100;
    const operatingMargin = num(bag, ["operatingMarginTTM"]);
    const evEbitda = num(bag, ["evEbitdaTTM"]);
    const totalDebt = num(bag, ["totalDebtRaw"]);
    const totalCash = num(bag, ["totalCashRaw"]);
    const ebitda = num(bag, ["ebitdaRaw"]);
    const netDebtEbitda =
      totalDebt != null && totalCash != null && ebitda != null && ebitda !== 0
        ? (totalDebt - totalCash) / ebitda
        : null;
    return { symbol, sector: gics?.sector ?? null, pe, peg, de, roe, operatingMargin, evEbitda, netDebtEbitda };
  } catch {
    return { symbol, sector: gics?.sector ?? null, ...EMPTY_METRICS };
  }
}

/**
 * Batch job: pull P/E, PEG, D/E, ROE for the whole S&P 500 via Yahoo (no Finnhub key
 * needed — same fallback path single-stock reports use when Finnhub is blocked), group
 * by GICS sector, and cache sorted (log-transformed where applicable) value arrays for
 * O(log n) percentile lookups. Mirrors sp500-top-upside-build.ts's pooling pattern.
 */
export async function buildSectorDistributions(): Promise<SectorDistributions> {
  const rows = await poolMap(SP500_TICKERS, CONCURRENCY, fetchOneSymbol);

  const raw: Record<string, number[]> = {};
  for (const row of rows) {
    if (!row.sector) continue;
    for (const metric of METRICS) {
      const value = row[metric];
      if (value == null) continue;
      const transformed = transformForRanking(metric, value);
      if (transformed == null) continue;
      const key = `${row.sector}:${metric}`;
      (raw[key] ??= []).push(transformed);
    }
  }

  const bySectorMetric: SectorDistributions["bySectorMetric"] = {};
  for (const [key, values] of Object.entries(raw)) {
    values.sort((a, b) => a - b);
    bySectorMetric[key] = { sortedValues: values, sampleSize: values.length };
  }

  return { generatedAt: new Date().toISOString(), bySectorMetric };
}

const MEMO_TTL_MS = 900_000;
let memo: { at: number; data: SectorDistributions } | null = null;
let inFlight: Promise<SectorDistributions> | null = null;

/** Non-blocking peek — returns the cached distributions only if already built and fresh. */
export function peekSectorDistributions(): SectorDistributions | null {
  if (memo && Date.now() - memo.at < MEMO_TTL_MS) return memo.data;
  return null;
}

/**
 * Shared accessor for the API route and report-builder. Deliberately a module-level memo
 * rather than `unstable_cache`: report-builder is itself wrapped in `unstable_cache`, and
 * a nested cache lookup opens a fresh scope that always misses — so the report would
 * rebuild all ~500 symbols on every call instead of reusing the warm result.
 * In-flight dedupe keeps concurrent callers on one build.
 */
export function getCachedSectorDistributions(): Promise<SectorDistributions> {
  const fresh = peekSectorDistributions();
  if (fresh) return Promise.resolve(fresh);
  if (inFlight) return inFlight;
  inFlight = buildSectorDistributions()
    .then((data) => {
      memo = { at: Date.now(), data };
      return data;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
