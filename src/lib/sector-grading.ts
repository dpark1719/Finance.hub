import type { LetterGrade } from "@/types/report";

export type SectorMetricKey = "pe" | "peg" | "de" | "roe" | "operatingMargin" | "evEbitda" | "netDebtEbitda";

/**
 * roic, revenueCagr3y, fcfYield, interestCoverage, piotroski, and altmanZ are NOT
 * sector-ranked — Yahoo's batch-fetchable fields either don't match the single-report's
 * definition closely enough (e.g. Yahoo's revenueGrowth is trailing-quarter YoY, not the
 * 3-year CAGR the report actually grades) or don't exist at all without a much heavier
 * per-symbol fetch (Altman Z's full balance sheet across 500 names). Those 6 stay
 * absolute-threshold graded; extending them would mean either a mismatched percentile
 * or ~500x the request volume, both worse than an honest absolute-threshold fallback.
 */

/** Right-skewed metrics get log-transformed before ranking so a handful of extreme
 * names (a 400x P/E outlier) don't distort rank order for everyone else. */
const LOG_TRANSFORMED: ReadonlySet<SectorMetricKey> = new Set(["pe", "peg", "evEbitda"]);

/** Below this sample size, percentile rank gets noisy — fall back to absolute thresholds. */
export const MIN_SECTOR_SAMPLE = 15;

/** Direction each metric should be ranked: "higher is better" or "lower is better". */
const HIGHER_IS_BETTER: Record<SectorMetricKey, boolean> = {
  pe: false,
  peg: false,
  de: false,
  roe: true,
  operatingMargin: true,
  evEbitda: false,
  netDebtEbitda: false,
};

export type SectorDistributions = {
  generatedAt: string;
  /** sortedValues are ascending, log-transformed for pe/peg. Keyed by `${sector}:${metric}`. */
  bySectorMetric: Record<string, { sortedValues: number[]; sampleSize: number }>;
};

export function transformForRanking(metric: SectorMetricKey, value: number): number | null {
  if (metric === "de" && value < 0) return null;
  // netDebtEbitda can legitimately be negative (net cash position) — unlike D/E, that's
  // not a data error, so it isn't rejected here.
  if (LOG_TRANSFORMED.has(metric)) {
    if (value <= 0) return null;
    return Math.log(value);
  }
  return value;
}

/** Binary-search percentile rank of `value` within `sorted` (ascending), 0-100. */
export function percentileRank(value: number, sorted: number[]): number {
  if (sorted.length === 0) return 50;
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  let upper=lo;
  while (upper < sorted.length && sorted[upper] === value) upper++;
  return Math.round(100*(lo+upper)/(2*sorted.length));
}

export type SectorGradeResult = {
  grade: LetterGrade;
  score: number | null;
  detail: string;
  usedSectorRank: boolean;
};

function letterFromScore(score: number | null): LetterGrade {
  if (score == null || Number.isNaN(score)) return "—";
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

const METRIC_LABEL: Record<SectorMetricKey, string> = {
  pe: "P/E",
  peg: "PEG",
  de: "D/E",
  roe: "ROE",
  operatingMargin: "Operating margin",
  evEbitda: "EV/EBITDA",
  netDebtEbitda: "Net debt/EBITDA",
};

/**
 * Percentile-rank a metric value against its GICS sector peers, falling back to the
 * given absolute-threshold grader when the sector has no cached distribution or too
 * thin a sample (< MIN_SECTOR_SAMPLE). Percentile IS the 0-100 score — it maps
 * directly onto the existing letterFromScore scale.
 */
export function gradeBySector(
  value: number | null,
  metric: SectorMetricKey,
  sector: string | null,
  distributions: SectorDistributions | null,
  fallback: () => { grade: LetterGrade; score: number | null; detail: string },
): SectorGradeResult {
  if (value == null) {
    const f = fallback();
    return { ...f, usedSectorRank: false };
  }

  const key = sector ? `${sector}:${metric}` : null;
  const dist = key ? distributions?.bySectorMetric[key] : undefined;

  if (!dist || dist.sampleSize < MIN_SECTOR_SAMPLE) {
    const f = fallback();
    return { ...f, usedSectorRank: false };
  }

  const transformed = transformForRanking(metric, value);
  if (transformed == null) {
    const f = fallback();
    return { ...f, usedSectorRank: false };
  }

  const rawRank = percentileRank(transformed, dist.sortedValues);
  const score = HIGHER_IS_BETTER[metric] ? rawRank : 100 - rawRank;

  const label = METRIC_LABEL[metric];
  const detail = HIGHER_IS_BETTER[metric]
    ? `${label} is higher than ~${rawRank}% of ${sector} peers (n=${dist.sampleSize} S&P 500 names) — sector-relative, not an absolute threshold.`
    : `${label} is lower (cheaper/less leveraged) than ~${100 - rawRank}% of ${sector} peers (n=${dist.sampleSize} S&P 500 names) — sector-relative, not an absolute threshold.`;

  return { grade: letterFromScore(score), score, detail, usedSectorRank: true };
}
