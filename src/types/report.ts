export type LetterGrade = "A" | "B" | "C" | "D" | "F" | "—";

export interface MetricBlock {
  id: string;
  title: string;
  subtitle: string;
  value: string;
  detail: string;
  grade: LetterGrade;
  score?: number;
}

export type Pillar = "value" | "quality" | "growth" | "safety";

export interface CompositeScore {
  score: number;
  grade: LetterGrade;
  pillars: Record<Pillar, { label: string; score: number | null; metricCount: number }>;
}

/**
 * Stable machine-readable code per warning, so the UI can filter/group without
 * pattern-matching on message text (which breaks silently if a message is reworded).
 */
export type ReportWarningCode =
  | "quote_failed"
  | "profile_failed"
  | "metrics_failed"
  | "cashflow_failed"
  | "yahoo_fallback_error"
  | "yahoo_gapfill_error"
  | "target_failed"
  | "target_unavailable"
  | "target_yahoo_error"
  | "fcf_yahoo_error"
  | "fcf_unavailable"
  | "rsi_unavailable"
  | "no_data";

export interface ReportWarning {
  code: ReportWarningCode;
  message: string;
}

export interface DataSourceSummary {
  totalFields: number;
  yahooFields: number;
}

export interface NewsHeadline {
  headline: string;
  url: string;
  source: string | null;
  publishedAt: string;
}

export interface StockReport {
  peerDate?:string|null;
  peerMetrics?:number;
  symbol: string;
  name: string | null;
  exchange: string | null;
  currency: string | null;
  lastPrice: number | null;
  asOf: string;
  metrics: MetricBlock[];
  warnings: ReportWarning[];
  /** Present when input was a company name (e.g. "apple") rather than a ticker. */
  resolutionNote?: string | null;
  /** Equal-weighted Value/Quality/Growth/Safety roll-up — null when no pillar has data. */
  composite?: CompositeScore | null;
  /** Compact "N/M fields from primary source" badge data — replaces the old blanket
   * "some figures use Yahoo" warning text. Null when no fallback tracking applies. */
  dataSource?: DataSourceSummary | null;
  /** Business summary (Yahoo — Finnhub's free-tier profile has no description field). */
  description?: string | null;
  industry?: string | null;
  website?: string | null;
  fullTimeEmployees?: number | null;
  /** Last ~14 days of headlines, newest first — what the company's been in the news for. */
  recentNews?: NewsHeadline[];
}
