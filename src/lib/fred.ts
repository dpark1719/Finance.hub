/**
 * FRED (Federal Reserve Economic Data) public API. Requires a free API key for every
 * request, including metadata lookups — confirmed by testing api.stlouisfed.org
 * unauthenticated, which 400s even on series existence checks. See getFredApiKey().
 */

const FRED_BASE = "https://api.stlouisfed.org/fred/series/observations";

export function getFredApiKey(): string | undefined {
  const raw = process.env["FRED_API_KEY"];
  if (raw == null) return undefined;
  const t = raw.trim().replace(/^["']|["']$/g, "").trim();
  return t || undefined;
}

export type FredObservation = { date: string; value: number };

/**
 * Series IDs confirmed against the live FRED catalog (checked directly — every FRED
 * endpoint requires a key even for metadata, so these couldn't be verified until now).
 *
 * BOJ/BOK: FRED carries "discount rate" series for both (INTDSRJPM193N, INTDSRKRM193N)
 * but they're stale/legacy instruments — Japan's stopped updating in 2017, and Korea's
 * has sat flat at 1.0% for months even though the real BOK base rate has been ~2.5-3%,
 * meaning that series tracks a different, disused rate, not the actual policy rate.
 * The "immediate rate / call money / interbank rate" series (IRSTCI01xxM156N) are
 * current (through mid-2026) and track close to the real policy rate, so those are
 * used instead — labeled as an interbank-rate proxy, not the literal official rate,
 * since no free source publishes the literal BOJ/BOK policy rate as a clean time series.
 */
export const FRED_SERIES = {
  fedFunds: "DFF",
  /** Target range upper bound — only moves on actual FOMC decisions, unlike DFF
   * (the effective/market overnight rate), which drifts by a few bp most days and
   * would otherwise make every day look like a "rate change" event. */
  fedFundsTargetUpper: "DFEDTARU",
  treasury2y: "DGS2",
  treasury5y: "DGS5",
  treasury10y: "DGS10",
  bojInterbankProxy: "IRSTCI01JPM156N",
  bokInterbankProxy: "IRSTCI01KRM156N",
  /**
   * OECD MEI "long-term government bond yield" series — the only Japan/Korea
   * government bond yields FRED carries for free. Monthly, 10-year only; FRED has
   * no shorter-maturity JGB/KTB series, so there's no free multi-tenor curve for
   * these two like there is for the US (DGS1..DGS30).
   */
  japan10y: "IRLTLT01JPM156N",
  korea10y: "IRLTLT01KRM156N",
} as const;

export async function fetchFredSeries(
  seriesId: string,
  opts?: { limit?: number; sortOrder?: "asc" | "desc" },
): Promise<FredObservation[]> {
  const apiKey = getFredApiKey();
  if (!apiKey) throw new Error("FRED_API_KEY is not set for this server environment.");

  const params = new URLSearchParams({
    series_id: seriesId,
    api_key: apiKey,
    file_type: "json",
    sort_order: opts?.sortOrder ?? "desc",
    limit: String(opts?.limit ?? 24),
  });

  const res = await fetch(`${FRED_BASE}?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`FRED ${seriesId}: HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    observations?: Array<{ date: string; value: string }>;
  };
  const obs = json.observations ?? [];
  return obs
    .filter((o) => o.value !== ".")
    .map((o) => ({ date: o.date, value: Number(o.value) }))
    .filter((o) => Number.isFinite(o.value));
}
