/**
 * Unofficial Yahoo Finance endpoints. Uses curl as HTTP transport to avoid
 * TLS fingerprint detection, cookie+crumb auth for quoteSummary, per-symbol
 * caches, and 429 retry with backoff.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

import {
  YAHOO_CHART_PRESETS,
  type YahooChartRangeKey,
} from "@/lib/yahoo-chart-presets";

export type { YahooChartRangeKey } from "@/lib/yahoo-chart-presets";

const UA = "Mozilla/5.0 (compatible)";

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

type Timed<T> = { at: number; data: T };
const CACHE_TTL_MS = 120_000;
const CHART_CACHE_TTL_MS = 90_000;
const fundCache = new Map<string, Timed<YahooFundamentals>>();
const chartCache = new Map<string, Timed<YahooChartResult>>();
/** Business descriptions barely change — cache far longer than quote/fundamental data. */
const DESCRIPTION_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const descriptionCache = new Map<string, Timed<YahooCompanyDescription | null>>();

function cacheGet<T>(m: Map<string, Timed<T>>, key: string, ttl: number): T | undefined {
  const e = m.get(key);
  if (!e) return undefined;
  if (Date.now() - e.at > ttl) {
    m.delete(key);
    return undefined;
  }
  return e.data;
}

function cacheSet<T>(m: Map<string, Timed<T>>, key: string, data: T) {
  m.set(key, { at: Date.now(), data });
}

/* ── curl-based HTTP transport (avoids TLS fingerprint blocking) ── */

interface CurlResult {
  status: number;
  body: string;
  headers: Record<string, string>;
}

/**
 * Async so concurrent Yahoo calls (Promise.all/allSettled in report-builder etc.)
 * actually overlap instead of blocking Node's event loop one at a time — this was
 * previously `execSync`, which serialized every "parallel" Yahoo fetch in practice.
 * Uses `execFile` with an argv array (not a shell string) so header values and the
 * URL never need shell-quoting/escaping.
 */
async function curlGet(
  url: string,
  opts?: { cookie?: string; extraHeaders?: Record<string, string>; timeout?: number },
): Promise<CurlResult> {
  const headerLines = [
    `User-Agent: ${UA}`,
    `Accept: application/json,text/plain,*/*`,
    `Accept-Language: en-US,en;q=0.9`,
    `Referer: https://finance.yahoo.com/`,
  ];
  if (opts?.cookie) headerLines.push(`Cookie: ${opts.cookie}`);
  for (const [k, v] of Object.entries(opts?.extraHeaders ?? {})) {
    headerLines.push(`${k}: ${v}`);
  }
  const timeout = opts?.timeout ?? 30;
  const args = ["-sS", "-m", String(timeout), "-D", "-"];
  for (const h of headerLines) args.push("-H", h);
  args.push(url);

  const { stdout: raw } = await execFileAsync("curl", args, {
    encoding: "utf-8",
    maxBuffer: 10 * 1024 * 1024,
    timeout: (timeout + 5) * 1000,
  });

  const headerEnd = raw.indexOf("\r\n\r\n");
  const headerSection = headerEnd >= 0 ? raw.slice(0, headerEnd) : "";
  const body = headerEnd >= 0 ? raw.slice(headerEnd + 4) : raw;

  let status = 0;
  const statusMatch = headerSection.match(/^HTTP\/[\d.]+ (\d+)/m);
  if (statusMatch) status = parseInt(statusMatch[1], 10);

  const headers: Record<string, string> = {};
  for (const line of headerSection.split("\r\n")) {
    const idx = line.indexOf(":");
    if (idx > 0) {
      const key = line.slice(0, idx).trim().toLowerCase();
      headers[key] = (headers[key] ? headers[key] + ", " : "") + line.slice(idx + 1).trim();
    }
  }
  return { status, body: body.trim(), headers };
}

/* ── Yahoo crumb + cookie session ─────────────────────────────── */

let crumbSession: { crumb: string; cookie: string; ts: number } | null = null;
/** Dedupes concurrent crumb fetches now that curlGet is async — without this,
 * N Yahoo calls racing with no valid session would each fetch their own crumb. */
let crumbSessionInFlight: Promise<{ crumb: string; cookie: string }> | null = null;
const CRUMB_TTL_MS = 600_000;

async function ensureCrumbSession(): Promise<{ crumb: string; cookie: string }> {
  if (crumbSession && Date.now() - crumbSession.ts < CRUMB_TTL_MS) {
    return crumbSession;
  }
  if (crumbSessionInFlight) return crumbSessionInFlight;

  crumbSessionInFlight = (async () => {
    try {
      const initRes = await curlGet("https://fc.yahoo.com/", {
        extraHeaders: { Accept: "text/html" },
      });
      const setCookieRaw = initRes.headers["set-cookie"] ?? "";
      const cookieStr = setCookieRaw
        .split(/,(?=\s*\w+=)/)
        .map((c) => c.split(";")[0].trim())
        .filter(Boolean)
        .join("; ");

      const crumbRes = await curlGet(
        "https://query2.finance.yahoo.com/v1/test/getcrumb",
        { cookie: cookieStr, extraHeaders: { Accept: "*/*" } },
      );
      if (crumbRes.status !== 200 || !crumbRes.body) {
        throw new Error(`Yahoo crumb fetch failed (${crumbRes.status})`);
      }

      crumbSession = { crumb: crumbRes.body.trim(), cookie: cookieStr, ts: Date.now() };
      return crumbSession;
    } finally {
      crumbSessionInFlight = null;
    }
  })();
  return crumbSessionInFlight;
}

/* ── High-level Yahoo fetchers using curl ─────────────────────── */

async function yahooCurlJson<T>(url: string, auth = false): Promise<{ status: number; data: T | null }> {
  let cookie: string | undefined;
  let finalUrl = url;
  if (auth) {
    const sess = await ensureCrumbSession();
    cookie = sess.cookie;
    const sep = url.includes("?") ? "&" : "?";
    finalUrl = `${url}${sep}crumb=${encodeURIComponent(sess.crumb)}`;
  }
  const res = await curlGet(finalUrl, { cookie });
  if (!res.body || res.status !== 200) return { status: res.status, data: null };
  try {
    return { status: res.status, data: JSON.parse(res.body) as T };
  } catch {
    return { status: res.status, data: null };
  }
}

/**
 * Circuit breaker for query1/query2.finance.yahoo.com — an undocumented endpoint that
 * can break without notice. After enough consecutive failures across ALL Yahoo calls
 * (this function is the shared choke point for both authed and unauthed requests),
 * new calls fail fast instead of each burning through the full retry+backoff sequence
 * during an outage. Cooldown backs off exponentially and resets on the first success.
 */
const CIRCUIT_FAILURE_THRESHOLD = 5;
const CIRCUIT_BASE_COOLDOWN_MS = 15_000;
const CIRCUIT_MAX_COOLDOWN_MS = 120_000;
const circuit = { consecutiveFailures: 0, openUntil: 0 };

function yahooCircuitIsOpen(): boolean {
  return Date.now() < circuit.openUntil;
}

function yahooCircuitRecordResult(ok: boolean): void {
  if (ok) {
    circuit.consecutiveFailures = 0;
    circuit.openUntil = 0;
    return;
  }
  circuit.consecutiveFailures++;
  if (circuit.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    const cooldown = Math.min(
      CIRCUIT_MAX_COOLDOWN_MS,
      CIRCUIT_BASE_COOLDOWN_MS * 2 ** (circuit.consecutiveFailures - CIRCUIT_FAILURE_THRESHOLD),
    );
    circuit.openUntil = Date.now() + cooldown;
  }
}

async function yahooCurlJsonWithRetry<T>(
  url: string,
  auth = false,
): Promise<{ status: number; data: T | null }> {
  if (yahooCircuitIsOpen()) {
    throw new Error(
      "Yahoo circuit breaker open — too many recent failures, skipping request to fail fast.",
    );
  }
  const backoffs = [0, 1500, 3000, 5000];
  let last: { status: number; data: T | null } = { status: 0, data: null };
  let refreshedCrumb = false;
  for (const wait of backoffs) {
    if (wait) await sleep(wait);
    last = await yahooCurlJson<T>(url, auth);
    if (last.status === 401 && auth && !refreshedCrumb) {
      crumbSession = null;
      refreshedCrumb = true;
      last = await yahooCurlJson<T>(url, auth);
    }
    if (last.status !== 429) {
      yahooCircuitRecordResult(last.status === 200);
      return last;
    }
  }
  yahooCircuitRecordResult(false);
  return last;
}


export function toYahooSymbol(finnhubSymbol: string): string {
  const s = finnhubSymbol.trim().toUpperCase();
  if (/^[A-Z]+\.[A-Z]{1,3}$/.test(s)) {
    return s.replace(".", "-");
  }
  return s;
}

/** One row from Yahoo `v7/finance/quote` (used for S&P 500 heatmap batches). */
export interface YahooV7QuoteRow {
  finnhubSymbol: string;
  /** Prefer long form for UI (heatmap tooltip, etc.). */
  companyName?: string;
  shortName?: string;
  /** ISO 4217 when Yahoo sends it (heatmap / upside panel). */
  currency: string | null;
  /** Analyst mean target when present on the batch quote (often absent — use `fetchYahooFundamentals`). */
  targetMean: number | null;
  marketCap: number | null;
  changePct: number | null;
  marketTime?: number | null;
  o: number | null;
  h: number | null;
  l: number | null;
  c: number | null;
  sharesOutstanding: number | null;
}

function parseYahooV7Num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}

/** Yahoo sometimes sends `targetMeanPrice` as a number or `{ raw }` on quote rows. */
function parseYahooV7TargetMean(r: Record<string, unknown>): number | null {
  const v = r.targetMeanPrice;
  const n = parseYahooV7Num(v);
  if (n != null) return n;
  if (v && typeof v === "object" && "raw" in v) {
    const raw = (v as { raw?: unknown }).raw;
    return parseYahooV7Num(raw);
  }
  return null;
}

function mapYahooV7Row(r: Record<string, unknown>): YahooV7QuoteRow {
  const sym = String(r.symbol ?? "");
  const longN =
    typeof r.longName === "string" ? r.longName.trim() : "";
  const shortN =
    typeof r.shortName === "string" ? r.shortName.trim() : "";
  const disp =
    typeof r.displayName === "string" ? r.displayName.trim() : "";
  const companyName = longN || shortN || disp || undefined;
  const cur = r.currency;
  return {
    finnhubSymbol: yahooTickerToFinnhub(sym),
    companyName,
    shortName: shortN || longN || disp || undefined,
    currency: typeof cur === "string" && cur.trim() ? cur.trim() : null,
    targetMean: parseYahooV7TargetMean(r),
    marketCap: parseYahooV7Num(r.marketCap),
    changePct: parseYahooV7Num(r.regularMarketChangePercent),
    marketTime: parseYahooV7Num(r.regularMarketTime),
    o: parseYahooV7Num(r.regularMarketOpen),
    h: parseYahooV7Num(r.regularMarketDayHigh),
    l: parseYahooV7Num(r.regularMarketDayLow),
    c: parseYahooV7Num(r.regularMarketPrice),
    sharesOutstanding: parseYahooV7Num(r.sharesOutstanding),
  };
}

async function fetchYahooQuotesV7(yahooSymbols: string[]): Promise<YahooV7QuoteRow[]> {
  if (yahooSymbols.length === 0) return [];
  const buildUrl = (crumb: string) => {
    const symList = yahooSymbols.join(",");
    return `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symList)}&crumb=${encodeURIComponent(crumb)}`;
  };

  let sess = await ensureCrumbSession();
  let res = await curlGet(buildUrl(sess.crumb), { cookie: sess.cookie });
  if (res.status === 401) {
    crumbSession = null;
    sess = await ensureCrumbSession();
    res = await curlGet(buildUrl(sess.crumb), { cookie: sess.cookie });
  }
  if (res.status !== 200) {
    throw new Error(`Yahoo quote v7 HTTP ${res.status}`);
  }
  let json: {
    quoteResponse?: {
      result?: Array<Record<string, unknown>>;
      error?: { code?: string; description?: string };
    };
  };
  try {
    json = JSON.parse(res.body) as typeof json;
  } catch {
    throw new Error("Yahoo quote v7: invalid JSON");
  }
  const qe = json.quoteResponse?.error;
  if (qe?.description) throw new Error(qe.description);
  const results = json.quoteResponse?.result ?? [];
  return results.map((row) => mapYahooV7Row(row));
}

type YahooSparkJson = {
  spark?: {
    result?: Array<{
      symbol?: string;
      close?: unknown[];
      timestamp?: unknown[];
      response?: Array<Record<string, unknown>>;
    }>;
  };
};

function sparkClosesFromResultItem(item: Record<string, unknown>): number[] {
  const flatClose = item.close;
  if (Array.isArray(flatClose)) {
    return flatClose.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  }
  const responses = item.response;
  if (!Array.isArray(responses) || responses.length === 0) return [];
  const r0 = responses[0];
  if (!r0 || typeof r0 !== "object") return [];
  const ind = r0.indicators as Record<string, unknown> | undefined;
  const quoteArr = ind?.quote as unknown[] | undefined;
  const q0 = quoteArr?.[0] as Record<string, unknown> | undefined;
  const closes = q0?.close;
  if (Array.isArray(closes)) {
    return closes.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  }
  return [];
}

function pctChangeFirstLast(closes: number[]): number | null {
  if (closes.length < 2) return null;
  const first = closes[0];
  const last = closes[closes.length - 1];
  if (first === 0 || !Number.isFinite(first) || !Number.isFinite(last)) return null;
  return (last / first - 1) * 100;
}

/**
 * Yahoo `v7/finance/spark` — batch period return % from first→last close in the series.
 * Uses curl (same transport as quotes). Keys are Finnhub-style symbols.
 */
async function fetchYahooSparkChunk(
  yahooSymbols: string[],
  range: string,
  interval: string,
): Promise<Map<string, number | null>> {
  const byFh = new Map<string, number | null>();
  if (yahooSymbols.length === 0) return byFh;
  const symList = yahooSymbols.join(",");
  const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(symList)}&range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
  const res = await curlGet(url);
  if (res.status !== 200) {
    throw new Error(`Yahoo spark HTTP ${res.status}`);
  }
  let json: YahooSparkJson;
  try {
    json = JSON.parse(res.body) as YahooSparkJson;
  } catch {
    throw new Error("Yahoo spark: invalid JSON");
  }
  const results = json.spark?.result ?? [];
  const seenFh = new Set<string>();
  for (const item of results) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const ySym = String(rec.symbol ?? "").trim();
    if (!ySym) continue;
    const fh = yahooTickerToFinnhub(ySym);
    const closes = sparkClosesFromResultItem(rec);
    byFh.set(fh, pctChangeFirstLast(closes));
    seenFh.add(fh);
  }
  for (const y of yahooSymbols) {
    const fh = yahooTickerToFinnhub(y);
    if (!seenFh.has(fh)) byFh.set(fh, null);
  }
  return byFh;
}

export async function fetchYahooSparkPeriodChangePercents(
  finnhubSymbols: readonly string[],
  range: string,
  interval: string,
  /** Yahoo rejects multi-symbol spark requests above ~20 tickers with HTTP 400. */
  batchSize = 20,
  pauseMs = 400,
): Promise<Map<string, number | null>> {
  const merged = new Map<string, number | null>();
  const yahooList = finnhubSymbols.map((s) => toYahooSymbol(s));
  for (let i = 0; i < yahooList.length; i += batchSize) {
    const chunkYahoo = yahooList.slice(i, i + batchSize);
    const chunkFh = finnhubSymbols.slice(i, i + batchSize);
    const part = await fetchYahooSparkChunk(chunkYahoo, range, interval);
    for (const fh of chunkFh) {
      merged.set(fh, part.get(fh) ?? null);
    }
    if (i + batchSize < yahooList.length && pauseMs > 0) await sleep(pauseMs);
  }
  return merged;
}

/**
 * Batched Yahoo quotes for many tickers (Finnhub-style symbols → Yahoo internally).
 * Uses cookie+crumb; spaces requests slightly to reduce 429s.
 */
export async function fetchYahooQuotesForFinnhubSymbols(
  finnhubSymbols: readonly string[],
  batchSize = 38,
  pauseMs = 320,
): Promise<Map<string, YahooV7QuoteRow>> {
  const map = new Map<string, YahooV7QuoteRow>();
  const yahooList = finnhubSymbols.map((s) => toYahooSymbol(s));
  for (let i = 0; i < yahooList.length; i += batchSize) {
    const chunk = yahooList.slice(i, i + batchSize);
    const rows = await fetchYahooQuotesV7(chunk);
    for (const row of rows) {
      map.set(row.finnhubSymbol, row);
    }
    if (i + batchSize < yahooList.length && pauseMs > 0) await sleep(pauseMs);
  }
  return map;
}

export interface YahooChartPoint {
  t: number;
  c: number;
}

export interface YahooChartResult {
  symbol: string;
  currency: string | null;
  points: YahooChartPoint[];
}

export interface YahooPriceTarget {
  targetMean?: number;
  targetHigh?: number;
  targetLow?: number;
  lastUpdated?: string;
}

export interface YahooFundamentals {
  target: YahooPriceTarget | null;
  fcf: { value: number; periodLabel: string } | null;
}

/** When Finnhub blocks or rate-limits (403/429) or data is thin, one Yahoo quoteSummary fills gaps. */
export interface YahooFinnhubFallbackResult {
  /** Minimal shape compatible with Finnhub `Quote` (`c` = last price). */
  quote: { c: number } | null;
  profile: {
    name?: string;
    exchange?: string;
    currency?: string;
    country?: string;
    shareOutstanding?: number;
  } | null;
  /** Keys aligned with Finnhub `/stock/metric` names where possible. */
  metricBag: Record<string, number | string | null | undefined>;
  fundamentals: YahooFundamentals;
  /** Finnhub profile2 convention (millions) — set when Yahoo has shares data even if name block is empty. */
  shareOutstandingMln?: number;
}

const fh403Cache = new Map<string, Timed<YahooFinnhubFallbackResult>>();

function yahooRaw(n: { raw?: number } | undefined): number | null {
  const v = n?.raw;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

type YahooQuoteFinancialData = {
  targetMeanPrice?: { raw?: number };
  targetHighPrice?: { raw?: number };
  targetLowPrice?: { raw?: number };
};

function parseTargetFromResult(
  fd: YahooQuoteFinancialData | undefined,
): YahooPriceTarget | null {
  if (!fd) return null;
  const mean = fd.targetMeanPrice?.raw;
  const high = fd.targetHighPrice?.raw;
  const low = fd.targetLowPrice?.raw;
  if (mean == null && high == null && low == null) return null;
  return { targetMean: mean, targetHigh: high, targetLow: low, lastUpdated: undefined };
}

function fcfFromCashflowBlock(
  stmts: Array<Record<string, { raw?: number; fmt?: string } | undefined>> | undefined,
  labelPrefix: string,
): { value: number; periodLabel: string } | null {
  if (!stmts?.length) return null;
  const row = stmts[0] as Record<string, { raw?: number; fmt?: string } | undefined>;
  const endRaw = row.endDate;
  const end =
    (typeof endRaw === "object" && endRaw?.fmt) ||
    (typeof endRaw === "object" && endRaw?.raw != null && String(endRaw.raw)) ||
    "latest";
  let fcf: number | undefined =
    row.freeCashflow?.raw ?? row.freeCashFlow?.raw ?? row.free_cash_flow?.raw;
  if (typeof fcf !== "number" || !Number.isFinite(fcf)) {
    for (const k of Object.keys(row)) {
      if (/free/i.test(k) && /cash/i.test(k)) {
        const v = row[k]?.raw;
        if (typeof v === "number" && Number.isFinite(v)) {
          fcf = v;
          break;
        }
      }
    }
  }
  if (typeof fcf !== "number" || !Number.isFinite(fcf)) return null;
  return { value: fcf, periodLabel: `${labelPrefix} ${end}`.trim() };
}

function parseFcfFromResult(
  r0: {
    cashflowStatementHistory?: {
      cashflowStatements?: Array<Record<string, { raw?: number; fmt?: string } | undefined>>;
    };
    cashflowStatementHistoryQuarterly?: {
      cashflowStatements?: Array<Record<string, { raw?: number; fmt?: string } | undefined>>;
    };
  } | undefined,
): { value: number; periodLabel: string } | null {
  const annual = fcfFromCashflowBlock(r0?.cashflowStatementHistory?.cashflowStatements, "Annual");
  if (annual) return annual;
  return fcfFromCashflowBlock(
    r0?.cashflowStatementHistoryQuarterly?.cashflowStatements,
    "Quarterly",
  );
}

export interface YahooCompanyDescription {
  longBusinessSummary: string;
  industry?: string;
  sector?: string;
  website?: string;
  fullTimeEmployees?: number;
}

/**
 * Static "what this company does" text — Finnhub's free-tier `/stock/profile2` has no
 * description field at all, so this always goes to Yahoo regardless of whether Finnhub
 * otherwise succeeded. Cached for a day since business summaries rarely change.
 */
export async function fetchYahooCompanyDescription(
  finnhubSymbol: string,
): Promise<YahooCompanyDescription | null> {
  const ySym = toYahooSymbol(finnhubSymbol);
  const key = `desc:${ySym}`;
  const hit = cacheGet(descriptionCache, key, DESCRIPTION_CACHE_TTL_MS);
  if (hit !== undefined) return hit;

  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ySym)}?modules=summaryProfile`;
  const { status, data: json } = await yahooCurlJsonWithRetry<{
    quoteSummary?: {
      error?: { description?: string };
      result?: Array<{
        summaryProfile?: {
          longBusinessSummary?: string;
          industry?: string;
          sector?: string;
          website?: string;
          fullTimeEmployees?: number;
        };
      }>;
    };
  }>(url, true);

  if (!json || status !== 200) {
    throw new Error(`Yahoo quoteSummary ${status}: ${status === 429 ? "Too Many Requests" : "failed"}`);
  }
  const qe = json.quoteSummary?.error;
  if (qe?.description) throw new Error(qe.description);
  const sp = json.quoteSummary?.result?.[0]?.summaryProfile;
  const summary = sp?.longBusinessSummary?.trim();
  const out: YahooCompanyDescription | null = summary
    ? {
        longBusinessSummary: summary,
        industry: sp?.industry,
        sector: sp?.sector,
        website: sp?.website,
        fullTimeEmployees: sp?.fullTimeEmployees,
      }
    : null;
  cacheSet(descriptionCache, key, out);
  return out;
}

/** One HTTP call: analyst target + cash flow history (cuts Yahoo traffic ~50%). */
export async function fetchYahooFundamentals(finnhubSymbol: string): Promise<YahooFundamentals> {
  const ySym = toYahooSymbol(finnhubSymbol);
  const key = `fund:${ySym}`;
  const hit = cacheGet(fundCache, key, CACHE_TTL_MS);
  if (hit) return hit;

  const modules =
    "financialData%2CcashflowStatementHistory%2CcashflowStatementHistoryQuarterly";
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ySym)}?modules=${modules}`;
  const { status, data: json } = await yahooCurlJsonWithRetry<{
    quoteSummary?: {
      error?: { description?: string };
      result?: Array<{
        financialData?: YahooQuoteFinancialData;
        cashflowStatementHistory?: {
          cashflowStatements?: Array<Record<string, { raw?: number; fmt?: string } | undefined>>;
        };
        cashflowStatementHistoryQuarterly?: {
          cashflowStatements?: Array<Record<string, { raw?: number; fmt?: string } | undefined>>;
        };
      }>;
    };
  }>(url, true);

  if (!json || status !== 200) {
    throw new Error(`Yahoo quoteSummary ${status}: ${status === 429 ? "Too Many Requests" : "failed"}`);
  }
  const qe = json.quoteSummary?.error;
  if (qe?.description) throw new Error(qe.description);
  const r0 = json.quoteSummary?.result?.[0];
  const out: YahooFundamentals = {
    target: parseTargetFromResult(r0?.financialData),
    fcf: parseFcfFromResult(r0),
  };
  cacheSet(fundCache, key, out);
  return out;
}

/**
 * Single quoteSummary when Finnhub blocks/rate-limits (403/429) or for gap-fill merges.
 * Warms `fundCache` so `fetchYahooFundamentals` avoids a duplicate request.
 */
export async function fetchYahooFinnhubFallback(
  finnhubSymbol: string,
): Promise<YahooFinnhubFallbackResult> {
  const ySym = toYahooSymbol(finnhubSymbol);
  const key = `fh403:${ySym}`;
  const hit = cacheGet(fh403Cache, key, CACHE_TTL_MS);
  if (hit) return hit;

  const modules =
    "price%2CsummaryProfile%2CdefaultKeyStatistics%2CfinancialData%2CcashflowStatementHistory%2CcashflowStatementHistoryQuarterly";
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ySym)}?modules=${modules}`;
  const { status, data: json } = await yahooCurlJsonWithRetry<{
    quoteSummary?: {
      error?: { description?: string };
      result?: Array<Record<string, unknown>>;
    };
  }>(url, true);

  if (!json || status !== 200) {
    throw new Error(
      `Yahoo quoteSummary ${status}: ${status === 429 ? "Too Many Requests" : "failed"}`,
    );
  }
  const qe = json.quoteSummary?.error;
  if (qe?.description) throw new Error(qe.description);
  const r0 = json.quoteSummary?.result?.[0];
  if (!r0) throw new Error("Yahoo quoteSummary: empty result");

  const price = r0.price as
    | {
        regularMarketPrice?: { raw?: number };
        currency?: string;
        exchangeName?: string;
        longName?: string;
        shortName?: string;
      }
    | undefined;

  const summaryProfile = r0.summaryProfile as
    | {
        longName?: string;
        shortName?: string;
        exchange?: string;
        country?: string;
      }
    | undefined;

  const stats = r0.defaultKeyStatistics as
    | Record<string, { raw?: number } | undefined>
    | undefined;

  const finData = r0.financialData as
    | (YahooQuoteFinancialData & {
        returnOnEquity?: { raw?: number };
        debtToEquity?: { raw?: number };
        operatingMargins?: { raw?: number };
        totalDebt?: { raw?: number };
        totalCash?: { raw?: number };
        ebitda?: { raw?: number };
      })
    | undefined;

  const last = yahooRaw(price?.regularMarketPrice);
  const quote = last != null ? { c: last } : null;

  const name =
    price?.longName?.trim() ||
    price?.shortName?.trim() ||
    summaryProfile?.longName?.trim() ||
    summaryProfile?.shortName?.trim() ||
    null;

  const sharesFull = yahooRaw(stats?.sharesOutstanding);
  const shareOutstanding =
    sharesFull != null && sharesFull > 0 ? sharesFull / 1_000_000 : undefined;

  const profile =
    name != null
      ? {
          name,
          exchange: price?.exchangeName ?? summaryProfile?.exchange,
          currency: price?.currency,
          country: summaryProfile?.country,
          ...(shareOutstanding != null ? { shareOutstanding } : {}),
        }
      : null;

  const metricBag: Record<string, number | string | null | undefined> = {};
  const trailEps = yahooRaw(stats?.trailingEps);
  if (trailEps != null) metricBag.epsTTM = trailEps;

  // Yahoo's defaultKeyStatistics.trailingPE is frequently absent even when price and
  // trailingEps both are — derive it (price / EPS) rather than silently dropping P/E.
  const trailPe = yahooRaw(stats?.trailingPE) ?? (last != null && trailEps != null && trailEps > 0 ? last / trailEps : null);
  if (trailPe != null) metricBag.peTTM = trailPe;
  const betaV = yahooRaw(stats?.beta);
  if (betaV != null) metricBag.beta = betaV;
  const peg = yahooRaw(stats?.pegRatio);
  if (peg != null) {
    metricBag.pegRatioTTM = peg;
    metricBag.pegTTM = peg;
  }
  const fwdPe = yahooRaw(stats?.forwardPE);
  if (fwdPe != null) metricBag.forwardPeRatio = fwdPe;
  const roe = yahooRaw(finData?.returnOnEquity);
  if (roe != null) metricBag.roeTTM = roe * 100; // decimal to percentage points
  const dte = yahooRaw(finData?.debtToEquity);
  if (dte != null) {
    metricBag.debtEquityTTM = dte / 100; // provider percent to multiple
  }
  const opMargin = yahooRaw(finData?.operatingMargins);
  if (opMargin != null) metricBag.operatingMarginTTM = opMargin * 100;
  const evEbitda = yahooRaw(stats?.enterpriseToEbitda);
  if (evEbitda != null) metricBag.evEbitdaTTM = evEbitda;
  const totalDebtRaw = yahooRaw(finData?.totalDebt);
  if (totalDebtRaw != null) metricBag.totalDebtRaw = totalDebtRaw;
  const totalCashRaw = yahooRaw(finData?.totalCash);
  if (totalCashRaw != null) metricBag.totalCashRaw = totalCashRaw;
  const ebitdaRaw = yahooRaw(finData?.ebitda);
  if (ebitdaRaw != null) metricBag.ebitdaRaw = ebitdaRaw;

  const trailDiv = yahooRaw(stats?.trailingAnnualDividendRate);
  const divRate = yahooRaw(stats?.dividendRate);
  const dps = trailDiv ?? divRate;
  if (dps != null) metricBag.dividendPerShareTTM = dps;

  const payoutRaw = yahooRaw(stats?.payoutRatio);
  if (payoutRaw != null && payoutRaw >= 0) {
    const asPct = payoutRaw * 100;
    metricBag.dividendPayoutRatioTTM = asPct;
  }

  const fundamentals: YahooFundamentals = {
    target: parseTargetFromResult(finData),
    fcf: parseFcfFromResult(
      r0 as {
        cashflowStatementHistory?: {
          cashflowStatements?: Array<Record<string, { raw?: number; fmt?: string } | undefined>>;
        };
        cashflowStatementHistoryQuarterly?: {
          cashflowStatements?: Array<Record<string, { raw?: number; fmt?: string } | undefined>>;
        };
      },
    ),
  };

  const out: YahooFinnhubFallbackResult = {
    quote,
    profile,
    metricBag,
    fundamentals,
    ...(shareOutstanding != null ? { shareOutstandingMln: shareOutstanding } : {}),
  };
  cacheSet(fh403Cache, key, out);
  cacheSet(fundCache, `fund:${ySym}`, fundamentals);
  return out;
}

export type YahooBalanceSheetSnapshot = {
  totalAssets: number;
  totalCurrentAssets: number;
  totalCurrentLiabilities: number;
  totalLiab: number;
  retainedEarnings: number;
  ebit: number;
  totalRevenue: number;
  periodLabel: string;
};

const balanceSheetCache = new Map<string, Timed<YahooBalanceSheetSnapshot | null>>();

/**
 * Balance sheet + income statement snapshot (most recent annual period) — used only by
 * the Altman Z-Score metric. Separate request from fetchYahooFinnhubFallback's hot path
 * since most metrics don't need it and it's a heavier quoteSummary call.
 */
/**
 * Yahoo deprecated the old quoteSummary balanceSheetHistory module (it now returns
 * empty statements — confirmed live against multiple tickers); fundamentals-timeseries
 * is what the current Yahoo Finance web UI actually uses for statement history.
 */
const TIMESERIES_TYPES = [
  "annualTotalAssets",
  "annualCurrentAssets",
  "annualCurrentLiabilities",
  "annualTotalLiabilitiesNetMinorityInterest",
  "annualTotalLiabilitiesAsReported",
  "annualRetainedEarnings",
  "annualEBIT",
  "annualTotalRevenue",
].join(",");

/** Falls back to an alternate Yahoo type name when the primary one returns no data
 * (confirmed live: annualTotalLiabilitiesNetMinorityInterest is sometimes empty). */
const LIABILITIES_TYPE_CANDIDATES = [
  "annualTotalLiabilitiesNetMinorityInterest",
  "annualTotalLiabilitiesAsReported",
];

type TimeseriesPoint = { asOfDate?: string; reportedValue?: { raw?: number } };

function latestTimeseriesValue(points: TimeseriesPoint[] | undefined): number | null {
  if (!points?.length) return null;
  for (let i = points.length - 1; i >= 0; i--) {
    const v = points[i]?.reportedValue?.raw;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

export async function fetchYahooBalanceSheet(
  finnhubSymbol: string,
): Promise<YahooBalanceSheetSnapshot | null> {
  const ySym = toYahooSymbol(finnhubSymbol);
  const key = `bs:${ySym}`;
  const hit = cacheGet(balanceSheetCache, key, CACHE_TTL_MS);
  if (hit !== undefined) return hit;

  const now = Math.floor(Date.now() / 1000);
  const fiveYearsAgo = now - 5 * 365 * 24 * 3600;
  const url =
    `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(ySym)}` +
    `?symbol=${encodeURIComponent(ySym)}&type=${TIMESERIES_TYPES}&period1=${fiveYearsAgo}&period2=${now}`;

  const { status, data: json } = await yahooCurlJsonWithRetry<{
    timeseries?: {
      error?: { description?: string };
      result?: Array<Record<string, TimeseriesPoint[] | undefined>>;
    };
  }>(url, true);

  if (!json || status !== 200) {
    cacheSet(balanceSheetCache, key, null);
    return null;
  }
  const rows = json.timeseries?.result ?? [];
  const byType = new Map<string, TimeseriesPoint[]>();
  for (const row of rows) {
    for (const t of TIMESERIES_TYPES.split(",")) {
      const v = row[t];
      if (v) byType.set(t, v);
    }
  }

  const totalAssets = latestTimeseriesValue(byType.get("annualTotalAssets"));
  const totalCurrentAssets = latestTimeseriesValue(byType.get("annualCurrentAssets"));
  const totalCurrentLiabilities = latestTimeseriesValue(byType.get("annualCurrentLiabilities"));
  let totalLiab: number | null = null;
  for (const t of LIABILITIES_TYPE_CANDIDATES) {
    totalLiab = latestTimeseriesValue(byType.get(t));
    if (totalLiab != null) break;
  }
  const retainedEarnings = latestTimeseriesValue(byType.get("annualRetainedEarnings"));
  const ebit = latestTimeseriesValue(byType.get("annualEBIT"));
  const totalRevenue = latestTimeseriesValue(byType.get("annualTotalRevenue"));

  if (
    totalAssets == null ||
    totalCurrentAssets == null ||
    totalCurrentLiabilities == null ||
    totalLiab == null ||
    retainedEarnings == null ||
    ebit == null ||
    totalRevenue == null
  ) {
    cacheSet(balanceSheetCache, key, null);
    return null;
  }

  const out: YahooBalanceSheetSnapshot = {
    totalAssets,
    totalCurrentAssets,
    totalCurrentLiabilities,
    totalLiab,
    retainedEarnings,
    ebit,
    totalRevenue,
    periodLabel: "latest annual",
  };
  cacheSet(balanceSheetCache, key, out);
  return out;
}

/** Space out chart after quoteSummary to reduce 429 bursts (call from report after fundamentals). */
export function yahooSpacingBeforeChart(): Promise<void> {
  return sleep(2500);
}

export async function fetchYahooChart(
  finnhubSymbol: string,
  key: YahooChartRangeKey,
): Promise<YahooChartResult> {
  const ySym = toYahooSymbol(finnhubSymbol);
  const { range, interval } = YAHOO_CHART_PRESETS[key];
  const ckey = `chart:${ySym}:${range}:${interval}`;
  const cached = cacheGet(chartCache, ckey, CHART_CACHE_TTL_MS);
  if (cached) return cached;

  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?interval=${interval}&range=${range}`;
  const { status, data: json } = await yahooCurlJsonWithRetry<{
    chart?: {
      error?: { description?: string };
      result?: Array<{
        timestamp?: number[];
        indicators?: { quote?: Array<{ close?: Array<number | null> }> };
        meta?: { currency?: string };
      }>;
    };
  }>(chartUrl, false);

  if (!json || status !== 200) {
    throw new Error(
      `Yahoo chart ${status}: ${status === 429 ? "Too Many Requests" : "failed"}`,
    );
  }
  const err = json.chart?.error;
  if (err?.description) throw new Error(err.description);
  const r = json.chart?.result?.[0];
  const ts = r?.timestamp;
  const closes = r?.indicators?.quote?.[0]?.close;
  if (!ts?.length || !closes?.length || ts.length !== closes.length) {
    throw new Error("Yahoo chart: missing series");
  }
  const points: YahooChartPoint[] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = closes[i];
    if (typeof c === "number" && Number.isFinite(c)) {
      points.push({ t: ts[i], c });
    }
  }
  if (!points.length) throw new Error("Yahoo chart: no valid closes");
  const result: YahooChartResult = {
    symbol: ySym,
    currency: r?.meta?.currency ?? null,
    points,
  };
  cacheSet(chartCache, ckey, result);
  return result;
}

/**
 * 12-1 month momentum (Jegadeesh-Titman): return from ~12 months ago to ~1 month ago,
 * excluding the most recent month to avoid the short-term reversal effect. Standard
 * academic momentum factor — REVIEW.md's suggested RSI replacement/supplement.
 */
export async function fetchMomentum12x1(finnhubSymbol: string): Promise<number | null> {
  const chart = await fetchYahooChart(finnhubSymbol, "1y");
  const points = chart.points;
  if (points.length < 2) return null;
  const now = points[points.length - 1].t;
  const oneMonthAgo = now - 30 * 24 * 3600;
  const twelveMonthsAgo = now - 365 * 24 * 3600;

  const closestTo = (target: number) =>
    points.reduce((best, p) => (Math.abs(p.t - target) < Math.abs(best.t - target) ? p : best));

  const p1mo = closestTo(oneMonthAgo);
  const p12mo = closestTo(twelveMonthsAgo);
  if (p12mo.c <= 0) return null;
  return ((p1mo.c - p12mo.c) / p12mo.c) * 100;
}

export async function fetchYahooClosesForRsi(finnhubSymbol: string): Promise<number[]> {
  const chart = await fetchYahooChart(finnhubSymbol, "3m");
  return chart.points.map((p) => p.c);
}

export async function fetchYahooPriceTarget(finnhubSymbol: string): Promise<YahooPriceTarget | null> {
  return (await fetchYahooFundamentals(finnhubSymbol)).target;
}

export async function fetchYahooLatestFreeCashflow(
  finnhubSymbol: string,
): Promise<{ value: number; periodLabel: string } | null> {
  return (await fetchYahooFundamentals(finnhubSymbol)).fcf;
}

/** Free-text search (e.g. "google" when Finnhub returns no hits). */
export async function searchYahooFinance(
  query: string,
): Promise<{ symbol: string; name: string } | null> {
  const q = query.trim().slice(0, 64);
  if (!q) return null;

  type SearchResponse = {
    quotes?: Array<{
      symbol?: string;
      quoteType?: string;
      shortname?: string;
      longname?: string;
    }>;
  };

  const hosts = ["query2.finance.yahoo.com", "query1.finance.yahoo.com"];
  for (const host of hosts) {
    const url = `https://${host}/v1/finance/search?q=${encodeURIComponent(q)}`;
    const { status, data: json } = await yahooCurlJson<SearchResponse>(url);
    if (status !== 200 || !json) continue;

    const quotes = json.quotes ?? [];
    const equities = quotes.filter((x) => x.quoteType === "EQUITY");
    const pick = equities[0] ?? quotes[0];
    if (!pick?.symbol) continue;
    const name = pick.longname?.trim() || pick.shortname?.trim() || pick.symbol;
    return { symbol: pick.symbol.trim().toUpperCase(), name };
  }
  return null;
}

/** Yahoo uses BRK-B; Finnhub uses BRK.B for class shares. */
export function yahooTickerToFinnhub(yahooSym: string): string {
  const u = yahooSym.trim().toUpperCase();
  const m = /^([A-Z0-9]+)\-([A-Z]{1,3})$/.exec(u);
  if (m) return `${m[1]}.${m[2]}`;
  return u;
}


// Yahoo Finance search news; only retain items whose related symbol matches.
export async function fetchYahooTickerNews(symbol: string) {
  const y=toYahooSymbol(symbol);
  type NewsResponse={news?:{title?:string;summary?:string;publisher?:string;link?:string;providerPublishTime?:number;relatedTickers?:string[]}[]};
  const {status,data}=await yahooCurlJson<NewsResponse>("https://query2.finance.yahoo.com/v1/finance/search?"+new URLSearchParams({q:y,quotesCount:"0",newsCount:"15"}));
  if(status!==200||!Array.isArray(data?.news)) throw Error("News unavailable");
  return data.news.filter(n=>n.relatedTickers?.some(t=>t.toUpperCase()===y)).map(n=>({headline:n.title,summary:n.summary,source:n.publisher,url:n.link,datetime:n.providerPublishTime,relatedTickers:n.relatedTickers}));
}
