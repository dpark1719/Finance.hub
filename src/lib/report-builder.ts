import {
  extractFcf,
  fetchCashFlows,
  fetchCandlesDaily,
  fetchCompanyNews,
  fetchIndicatorsRsi,
  fetchPriceTarget,
  fetchProfile,
  fetchQuote,
  fetchRecommendationTrends,
  fetchStockMetrics,
  isFinnhubBlockedOrRateLimited,
  lastRsiFromIndicator,
  num,
  type Profile,
  type StockMetricBag,
} from "@/lib/finnhub";
import {
  fetchMomentum12x1,
  fetchYahooBalanceSheet,
  fetchYahooClosesForRsi,
  fetchYahooCompanyDescription,
  fetchYahooFinnhubFallback,
  fetchYahooFundamentals,
  yahooSpacingBeforeChart,
  type YahooFundamentals,
} from "@/lib/yahoo";
import {
  buildMetricBlock,
  gradeAltmanZ,
  gradeBeta,
  gradeDe,
  gradeEvEbitda,
  gradeFcf,
  gradeFcfYield,
  gradeInterestCoverage,
  gradeMarginTrend,
  gradeMomentum12x1,
  gradeNetDebtToEbitda,
  gradePayout,
  gradePeg,
  gradePe,
  gradePiotroski,
  gradeRevenueCagr3y,
  gradeRoe,
  gradeRoic,
  gradeRsi,
  gradeUpside,
} from "@/lib/grades";
import { rsiFromCloses } from "@/lib/rsi";
import { computeCompositeScore } from "@/lib/composite-score";
import { gradeBySector, type SectorDistributions } from "@/lib/sector-grading";
import {
  getCachedSectorDistributions,
  peekSectorDistributions,
} from "@/lib/sp500-sector-distributions-build";
import { SP500_GICS } from "@/lib/sp500-lookup.generated";
import type { ReportWarning, ReportWarningCode, StockReport } from "@/types/report";

function warn(code: ReportWarningCode, message: string): ReportWarning {
  return { code, message };
}

function rejectionReason(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function normalizeGrowthRate(raw: number | null): number | null {
  if (raw == null || !Number.isFinite(raw)) return null;
  if (Math.abs(raw) < 1) return raw * 100;
  return raw;
}

function computePeg(pe: number | null, metrics: StockMetricBag | undefined): number | null {
  const direct = num(metrics ?? {}, ["pegTTM", "pegRatioTTM", "pegFiveYearAvg"]);
  if (direct != null && direct > 0) return direct;
  if (pe == null || pe <= 0) return null;
  const gRaw = num(metrics ?? {}, [
    "epsGrowthTTMYoy",
    "epsGrowthQuarterlyYoy",
    "revenueGrowthTTMYoy",
    "revenueGrowthQuarterlyYoy",
  ]);
  const g = normalizeGrowthRate(gRaw);
  if (g == null || g <= 0) return null;
  return pe / g;
}

function computePayoutPct(metrics: StockMetricBag | undefined): number | null {
  const direct = num(metrics ?? {}, ["dividendPayoutRatioTTM", "payoutRatioTTM"]);
  if (direct != null && direct >= 0) {
    const pct = direct > 0 && direct <= 1 ? direct * 100 : direct;
    if (pct >= 0 && pct <= 150) return pct;
  }
  const dps = num(metrics ?? {}, ["dividendPerShareTTM", "dividendPerShareAnnual"]);
  const eps = num(metrics ?? {}, ["epsTTM", "epsBasicTTM", "epsAnnual"]);
  if (dps == null || eps == null || eps <= 0) return null;
  return (dps / eps) * 100;
}

function totalFcf(
  fcfRaw: number | null,
  perShare: boolean,
  profile: Profile | undefined,
): number | null {
  if (fcfRaw == null) return null;
  if (!perShare) return fcfRaw;
  const sh = profile?.shareOutstanding;
  if (typeof sh !== "number" || !Number.isFinite(sh) || sh <= 0) return fcfRaw;
  // Finnhub profile reports shareOutstanding in millions
  return fcfRaw * sh * 1_000_000;
}

function lastPriceMissing(quote: { c?: number } | null): boolean {
  const c = quote?.c;
  return c == null || !Number.isFinite(Number(c));
}

/**
 * Building sector distributions means ~500 Yahoo calls (~15s cold) — far too slow to
 * block a single stock's report on. Every sector-relative grade already falls back to
 * absolute thresholds when distributions are absent, so we wait only briefly: if the
 * cache is warm the report gets percentile grades, otherwise it ships with absolute
 * grades while the build keeps running to warm the cache for subsequent requests.
 */
const SECTOR_DIST_WAIT_MS = 2_000;

function sectorDistributionsIfWarm(): Promise<SectorDistributions | null> {
  const warm = peekSectorDistributions();
  if (warm) return Promise.resolve(warm);

  const build = getCachedSectorDistributions();
  // Prevents an unhandled rejection when we stop awaiting the build below.
  build.catch(() => {});
  return Promise.race([
    build,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SECTOR_DIST_WAIT_MS)),
  ]);
}

function metricBagNeedsYahoo(
  metricRes: PromiseSettledResult<{ metric?: StockMetricBag } | null>,
  bag: StockMetricBag | undefined,
): boolean {
  if (metricRes.status === "rejected") return true;
  const m = bag ?? {};
  const hasPe = num(m, ["peTTM", "peNormalizedAnnual", "peAnnual"]) != null;
  const hasBeta = num(m, ["beta"]) != null;
  return !hasPe && !hasBeta;
}

export async function buildStockReport(
  symbolRaw: string,
  resolutionNote: string | null = null,
): Promise<StockReport> {
  const symbol = symbolRaw.trim().toUpperCase();
  let warnings: ReportWarning[] = [];
  if (!symbol) {
    return {
      symbol: "",
      name: null,
      exchange: null,
      currency: null,
      lastPrice: null,
      asOf: new Date().toISOString(),
      metrics: [],
      warnings: [warn("no_data", "Enter a valid ticker symbol.")],
      resolutionNote: resolutionNote ?? null,
    };
  }

  const [
    quoteRes,
    profileRes,
    targetRes,
    metricRes,
    cfRes,
    recommendationRes,
    rsiRes,
    candleRes,
    sectorDistRes,
    balanceSheetRes,
    momentumRes,
    descriptionRes,
    newsRes,
  ] = await Promise.allSettled([
    fetchQuote(symbol),
    fetchProfile(symbol),
    fetchPriceTarget(symbol),
    fetchStockMetrics(symbol),
    fetchCashFlows(symbol),
    fetchRecommendationTrends(symbol),
    fetchIndicatorsRsi(symbol),
    fetchCandlesDaily(symbol),
    sectorDistributionsIfWarm(),
    fetchYahooBalanceSheet(symbol),
    fetchMomentum12x1(symbol),
    fetchYahooCompanyDescription(symbol),
    fetchCompanyNews(symbol, 14),
  ]);

  // Supplementary, non-critical — no warnings pushed on failure, just empty/null.
  const description = descriptionRes.status === "fulfilled" ? descriptionRes.value : null;
  const recentNews =
    newsRes.status === "fulfilled" && Array.isArray(newsRes.value)
      ? newsRes.value
          .filter((n) => n.headline && n.url && n.datetime)
          .sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0))
          .slice(0, 6)
          .map((n) => ({
            headline: n.headline!.trim(),
            url: n.url!,
            source: n.source ?? null,
            publishedAt: new Date((n.datetime ?? 0) * 1000).toISOString(),
          }))
      : [];

  let quote = quoteRes.status === "fulfilled" ? quoteRes.value : null;
  if (quoteRes.status === "rejected") {
    warnings.push(warn("quote_failed", `Quote request failed: ${rejectionReason(quoteRes.reason)}`));
  }
  let profile = profileRes.status === "fulfilled" ? profileRes.value : null;
  if (profileRes.status === "rejected") {
    warnings.push(warn("profile_failed", `Profile request failed: ${rejectionReason(profileRes.reason)}`));
  }
  let stockMetric =
    metricRes.status === "fulfilled" ? metricRes.value : null;
  if (metricRes.status === "rejected") {
    warnings.push(
      warn("metrics_failed", `Fundamental metrics request failed: ${rejectionReason(metricRes.reason)}`),
    );
  }
  const cf = cfRes.status === "fulfilled" ? cfRes.value : undefined;
  if (cfRes.status === "rejected" && !isFinnhubBlockedOrRateLimited(cfRes.reason)) {
    warnings.push(warn("cashflow_failed", `Cash flow statement failed: ${rejectionReason(cfRes.reason)}`));
  }

  let priceTarget =
    targetRes.status === "fulfilled" ? targetRes.value : null;
  // Distinct fields sourced from Yahoo instead of Finnhub — powers the compact
  // "N/M fields from primary source" badge (replaces the old blanket warning text).
  const yahooSourcedFields = new Set<string>();
  let yahooFundamentalsPrefetched: YahooFundamentals | null = null;

  const fhQuoteBlocked =
    quoteRes.status === "rejected" && isFinnhubBlockedOrRateLimited(quoteRes.reason);
  const fhProfileBlocked =
    profileRes.status === "rejected" && isFinnhubBlockedOrRateLimited(profileRes.reason);
  const fhMetricsBlocked =
    metricRes.status === "rejected" && isFinnhubBlockedOrRateLimited(metricRes.reason);

  if (fhQuoteBlocked || fhProfileBlocked || fhMetricsBlocked) {
    try {
      const fb = await fetchYahooFinnhubFallback(symbol);
      yahooFundamentalsPrefetched = fb.fundamentals;
      if (fhQuoteBlocked && fb.quote) {
        quote = fb.quote;
        warnings = warnings.filter((w) => w.code !== "quote_failed");
        yahooSourcedFields.add("quote");
      }
      if (fhProfileBlocked && fb.profile?.name) {
        profile = {
          ...profile,
          name: fb.profile.name,
          exchange: fb.profile.exchange ?? profile?.exchange,
          currency: fb.profile.currency ?? profile?.currency,
          country: fb.profile.country ?? profile?.country,
          shareOutstanding: profile?.shareOutstanding ?? fb.profile.shareOutstanding,
        };
        warnings = warnings.filter((w) => w.code !== "profile_failed");
        yahooSourcedFields.add("profile");
      }
      if (fhMetricsBlocked && Object.keys(fb.metricBag).length > 0) {
        stockMetric = {
          metric: { ...(stockMetric?.metric ?? {}), ...fb.metricBag },
        };
        warnings = warnings.filter((w) => w.code !== "metrics_failed");
        yahooSourcedFields.add("metrics");
      }
    } catch (e) {
      warnings.push(warn("yahoo_fallback_error", `Yahoo fallback (Finnhub blocked/rate-limited): ${rejectionReason(e)}`));
    }
  }

  const gapNeeded =
    lastPriceMissing(quote) ||
    !String(profile?.name ?? "").trim() ||
    metricBagNeedsYahoo(metricRes, stockMetric?.metric);

  if (gapNeeded) {
    try {
      const fb = await fetchYahooFinnhubFallback(symbol);
      if (!yahooFundamentalsPrefetched) yahooFundamentalsPrefetched = fb.fundamentals;

      if (lastPriceMissing(quote) && fb.quote?.c != null && Number.isFinite(fb.quote.c)) {
        quote = fb.quote;
        warnings = warnings.filter((w) => w.code !== "quote_failed");
        yahooSourcedFields.add("quote");
      }

      if (fb.profile?.name?.trim()) {
        if (!String(profile?.name ?? "").trim()) {
          profile = {
            ...profile,
            name: fb.profile.name,
            exchange: fb.profile.exchange ?? profile?.exchange,
            currency: fb.profile.currency ?? profile?.currency,
            country: fb.profile.country ?? profile?.country,
            shareOutstanding: profile?.shareOutstanding ?? fb.profile.shareOutstanding,
          };
          warnings = warnings.filter((w) => w.code !== "profile_failed");
          yahooSourcedFields.add("profile");
        } else {
          const prev = profile!;
          profile = {
            ...prev,
            exchange: prev.exchange ?? fb.profile.exchange,
            currency: prev.currency ?? fb.profile.currency,
            country: prev.country ?? fb.profile.country,
            shareOutstanding: prev.shareOutstanding ?? fb.profile.shareOutstanding,
          };
          if (
            (prev.exchange == null && fb.profile.exchange != null) ||
            (prev.currency == null && fb.profile.currency != null) ||
            (prev.country == null && fb.profile.country != null) ||
            (prev.shareOutstanding == null && fb.profile.shareOutstanding != null)
          ) {
            yahooSourcedFields.add("profile");
          }
        }
      }

      if (
        fb.shareOutstandingMln != null &&
        profile &&
        (profile.shareOutstanding == null || !Number.isFinite(profile.shareOutstanding))
      ) {
        profile = { ...profile, shareOutstanding: fb.shareOutstandingMln };
        yahooSourcedFields.add("profile");
      }

      if (Object.keys(fb.metricBag).length > 0) {
        const m0 = { ...(stockMetric?.metric ?? {}) };
        let touched = false;
        for (const [k, v] of Object.entries(fb.metricBag)) {
          if (v === undefined) continue;
          if (m0[k] == null) {
            (m0 as Record<string, unknown>)[k] = v;
            touched = true;
          }
        }
        if (touched) {
          stockMetric = { metric: m0 };
          yahooSourcedFields.add("metrics");
        }
        if (metricRes.status === "rejected" && touched) {
          warnings = warnings.filter((w) => w.code !== "metrics_failed");
        }
      }
    } catch (e) {
      warnings.push(warn("yahoo_gapfill_error", `Yahoo gap-fill: ${rejectionReason(e)}`));
    }
  }

  const targetLooksEmpty = (t: typeof priceTarget) =>
    t == null ||
    (t.targetMean == null && t.targetMedian == null && t.targetHigh == null);

  if (targetRes.status === "rejected" && !isFinnhubBlockedOrRateLimited(targetRes.reason)) {
    warnings.push(warn("target_failed", `Price target request failed: ${rejectionReason(targetRes.reason)}`));
  }

  const bag = stockMetric?.metric;
  const lastPriceRaw = quote?.c ?? null;
  let {
    value: fcfNum,
    period: fcfPeriod,
    perShare: fcfIsPerShare,
  } = extractFcf(cf, bag, lastPriceRaw);

  const target403 =
    targetRes.status === "rejected" && isFinnhubBlockedOrRateLimited(targetRes.reason);
  const targetEmpty =
    targetRes.status === "fulfilled" && targetLooksEmpty(priceTarget);
  const needTargetYahoo = target403 || targetEmpty;
  const needFcfYahoo = fcfNum == null;

  if (needTargetYahoo || needFcfYahoo) {
    try {
      const yf: YahooFundamentals =
        yahooFundamentalsPrefetched ?? (await fetchYahooFundamentals(symbol));
      const yt = yf.target;
      if (
        needTargetYahoo &&
        yt &&
        (yt.targetMean != null || yt.targetHigh != null)
      ) {
        if (target403) {
          priceTarget = {
            targetMean: yt.targetMean,
            targetHigh: yt.targetHigh,
            targetLow: yt.targetLow,
            lastUpdated: yt.lastUpdated,
          };
        } else {
          priceTarget = {
            ...priceTarget,
            targetMean: yt.targetMean ?? priceTarget?.targetMean,
            targetHigh: yt.targetHigh ?? priceTarget?.targetHigh,
            targetLow: yt.targetLow ?? priceTarget?.targetLow,
          };
        }
        yahooSourcedFields.add("target");
      } else if (needTargetYahoo) {
        warnings.push(
          warn("target_unavailable", "Analyst price target unavailable (Finnhub blocked/rate-limited or empty; Yahoo had no target)."),
        );
      }

      if (needFcfYahoo && yf.fcf) {
        fcfNum = yf.fcf.value;
        fcfPeriod = `${yf.fcf.periodLabel} (Yahoo)`;
        fcfIsPerShare = false;
        yahooSourcedFields.add("fcf");
      } else if (needFcfYahoo && !yf.fcf) {
        if (cfRes.status === "rejected" && isFinnhubBlockedOrRateLimited(cfRes.reason)) {
          warnings.push(
            warn("fcf_unavailable", "Free cash flow unavailable (Finnhub blocked/rate-limited; Yahoo cash flow line missing)."),
          );
        } else {
          warnings.push(
            warn("fcf_unavailable", "Free cash flow not available from Finnhub or Yahoo for this symbol."),
          );
        }
      }
    } catch (e) {
      if (needTargetYahoo) {
        warnings.push(warn("target_yahoo_error", `Analyst price target (Yahoo): ${rejectionReason(e)}`));
      }
      if (needFcfYahoo) {
        warnings.push(warn("fcf_yahoo_error", `Free cash flow (Yahoo): ${rejectionReason(e)}`));
      }
    }
  }

  if (fcfNum != null) {
    warnings = warnings.filter((w) => w.code !== "cashflow_failed");
  }

  const lastPrice = lastPriceRaw;
  const targetMean = priceTarget?.targetMean ?? null;

  const pe = num(bag ?? {}, ["peTTM", "peNormalizedAnnual", "peAnnual"]);

  const upsidePct =
    lastPrice != null && targetMean != null && lastPrice !== 0
      ? ((targetMean - lastPrice) / lastPrice) * 100
      : null;

  const peg = computePeg(pe, bag);
  const de = num(bag ?? {}, [
    "totalDebt/totalEquityAnnual",
    "totalDebt/totalEquityQuarterly",
    "longTermDebt/equityAnnual",
    "longTermDebt/equityQuarterly",
    "debtEquityTTM",
    "debtEquityAnnual",
    "debtEquityQuarterly",
  ]);

  const fcfTotal = totalFcf(fcfNum, fcfIsPerShare, profile ?? undefined);

  let roe = num(bag ?? {}, ["roeTTM", "roeAnnual", "roeQuarterly"]);
  if (roe != null && roe <= 2) roe = roe * 100;

  let rsi: number | null = null;
  if (rsiRes.status === "fulfilled") {
    rsi = lastRsiFromIndicator(rsiRes.value);
  }
  if (rsi == null && candleRes.status === "fulfilled") {
    const closes = candleRes.value.c;
    if (closes?.length) rsi = rsiFromCloses(closes, 14);
  }
  if (rsi == null) {
    try {
      await yahooSpacingBeforeChart();
      const closes = await fetchYahooClosesForRsi(symbol);
      if (closes.length >= 15) {
        rsi = rsiFromCloses(closes, 14);
        yahooSourcedFields.add("rsi");
      } else {
        const indFail =
          rsiRes.status === "rejected"
            ? rejectionReason(rsiRes.reason)
            : "no RSI series";
        const cndFail =
          candleRes.status === "rejected"
            ? rejectionReason(candleRes.reason)
            : "no candles";
        warnings.push(
          warn("rsi_unavailable", `RSI unavailable (${indFail}; ${cndFail}; Yahoo: too few daily bars).`),
        );
      }
    } catch (e) {
      const indFail =
        rsiRes.status === "rejected"
          ? rejectionReason(rsiRes.reason)
          : "no RSI series";
      const cndFail =
        candleRes.status === "rejected"
          ? rejectionReason(candleRes.reason)
          : "no candles";
      warnings.push(warn("rsi_unavailable", `RSI unavailable (${indFail}; ${cndFail}; Yahoo: ${rejectionReason(e)}).`));
    }
  }

  // Compact "N/M fields from primary source" badge — replaces the old blanket
  // "FYI: some figures use Yahoo" warning text with structured data the UI can render
  // as a small badge instead of a wall of text.
  const TRACKED_FIELDS = ["quote", "profile", "metrics", "target", "fcf", "rsi"];
  const dataSource = {
    totalFields: TRACKED_FIELDS.length,
    yahooFields: yahooSourcedFields.size,
  };

  const beta = num(bag ?? {}, ["beta"]) ?? null;

  const momentum12x1 = momentumRes.status === "fulfilled" ? momentumRes.value : null;

  // Analyst coverage count + target dispersion (REVIEW.md: "25% upside from 3 analysts
  // is a materially weaker signal than from 40"). Free tier has no dedicated
  // analyst-count field — /stock/recommendation's latest-period rating counts are used
  // as a coverage proxy; dispersion comes from the high/low targets already fetched.
  let analystCount: number | null = null;
  if (recommendationRes.status === "fulfilled" && recommendationRes.value?.length) {
    const latest = recommendationRes.value[0];
    analystCount =
      latest.strongBuy + latest.buy + latest.hold + latest.sell + latest.strongSell;
  }
  const targetHigh = priceTarget?.targetHigh ?? null;
  const targetLow = priceTarget?.targetLow ?? null;
  const targetDispersionPct =
    targetHigh != null && targetLow != null && targetMean != null && targetMean !== 0
      ? ((targetHigh - targetLow) / targetMean) * 100
      : null;

  const payoutPct = computePayoutPct(bag);

  const sectorDistributions: SectorDistributions | null =
    sectorDistRes.status === "fulfilled" ? sectorDistRes.value : null;
  const gicsSector = SP500_GICS[symbol]?.sector ?? null;
  const isFinancials = gicsSector === "Financials";

  const gPeSector = gradeBySector(pe, "pe", gicsSector, sectorDistributions, () => gradePe(pe));
  const gPegSector = gradeBySector(peg, "peg", gicsSector, sectorDistributions, () => gradePeg(peg));
  const gRoeSector = gradeBySector(roe, "roe", gicsSector, sectorDistributions, () => gradeRoe(roe));

  const gPe = gPeSector;
  const gUpside = gradeUpside(upsidePct);
  const gPeg = gPegSector;
  // D/E isn't meaningful for financials (leverage is the business model) — show "—" instead
  // of a misleading grade rather than sector-ranking a metric that shouldn't be graded at all.
  const gDe = isFinancials
    ? { grade: "—" as const, score: null, detail: "D/E isn't a meaningful signal for Financials — leverage is the business model, not a risk flag." }
    : gradeBySector(de, "de", gicsSector, sectorDistributions, () => gradeDe(de));
  const gFcf = isFinancials
    ? { grade: "—" as const, score: null, detail: "FCF isn't a meaningful signal for Financials — bank/insurer cash flow statements don't map cleanly to this metric." }
    : gradeFcf(fcfTotal, profile?.currency ?? null);
  const gRoe = gRoeSector;
  const gRsi = gradeRsi(rsi);
  const gMomentum = gradeMomentum12x1(momentum12x1);
  const gBeta = gradeBeta(beta);
  const gPay = gradePayout(payoutPct);

  // ── New metrics (REVIEW.md Track 2 step 3) — absolute-threshold graded for now;
  // sector-relative grading for these is deferred (would need the sector-distributions
  // batch build extended to pull several more Yahoo fields not currently fetched there).
  const marketCapM = num(bag ?? {}, ["marketCapitalization"]);
  const enterpriseValueM = num(bag ?? {}, ["enterpriseValue"]);
  const evEbitda = num(bag ?? {}, ["evEbitdaTTM"]);
  const interestCoverage = num(bag ?? {}, ["netInterestCoverageTTM", "netInterestCoverageAnnual"]);
  const roic = num(bag ?? {}, ["roiTTM", "roiAnnual"]);
  const revenueCagr3y = num(bag ?? {}, ["revenueGrowth3Y"]);
  const grossMarginTTM = num(bag ?? {}, ["grossMarginTTM"]);
  const grossMargin5Y = num(bag ?? {}, ["grossMargin5Y"]);
  const operatingMarginTTM = num(bag ?? {}, ["operatingMarginTTM"]);
  const operatingMargin5Y = num(bag ?? {}, ["operatingMargin5Y"]);
  const roaTTM = num(bag ?? {}, ["roaTTM"]);
  const roa5Y = num(bag ?? {}, ["roa5Y"]);
  const currentRatioAnnual = num(bag ?? {}, ["currentRatioAnnual"]);
  const currentRatioQuarterly = num(bag ?? {}, ["currentRatioQuarterly"]);
  const ltDebtEquityAnnual = num(bag ?? {}, ["longTermDebt/equityAnnual"]);
  const ltDebtEquityQuarterly = num(bag ?? {}, ["longTermDebt/equityQuarterly"]);
  const assetTurnoverAnnual = num(bag ?? {}, ["assetTurnoverAnnual"]);
  const assetTurnoverTTM = num(bag ?? {}, ["assetTurnoverTTM"]);

  const fcfYieldPct =
    fcfTotal != null && marketCapM != null && marketCapM > 0
      ? (fcfTotal / (marketCapM * 1_000_000)) * 100
      : null;

  const netDebtToEbitda =
    enterpriseValueM != null && marketCapM != null && evEbitda != null && enterpriseValueM !== 0
      ? (evEbitda * (enterpriseValueM - marketCapM)) / enterpriseValueM
      : null;

  // Reduced-criteria Piotroski proxy (see gradePiotroski doc comment) — only criteria
  // with both inputs available count toward maxPossible, so thin data doesn't get
  // penalized as if every unavailable criterion failed.
  let piotroskiScore = 0;
  let piotroskiMax = 0;
  if (roaTTM != null) {
    piotroskiMax++;
    if (roaTTM > 0) piotroskiScore++;
  }
  if (fcfTotal != null) {
    piotroskiMax++;
    if (fcfTotal > 0) piotroskiScore++;
  }
  if (roaTTM != null && roa5Y != null) {
    piotroskiMax++;
    if (roaTTM > roa5Y) piotroskiScore++;
  }
  if (ltDebtEquityQuarterly != null && ltDebtEquityAnnual != null) {
    piotroskiMax++;
    if (ltDebtEquityQuarterly < ltDebtEquityAnnual) piotroskiScore++;
  }
  if (currentRatioQuarterly != null && currentRatioAnnual != null) {
    piotroskiMax++;
    if (currentRatioQuarterly > currentRatioAnnual) piotroskiScore++;
  }
  if (grossMarginTTM != null && grossMargin5Y != null) {
    piotroskiMax++;
    if (grossMarginTTM > grossMargin5Y) piotroskiScore++;
  }
  if (assetTurnoverTTM != null && assetTurnoverAnnual != null) {
    piotroskiMax++;
    if (assetTurnoverTTM > assetTurnoverAnnual) piotroskiScore++;
  }

  const balanceSheet = balanceSheetRes.status === "fulfilled" ? balanceSheetRes.value : null;
  let altmanZ: number | null = null;
  if (balanceSheet && marketCapM != null) {
    const marketCapRaw = marketCapM * 1_000_000;
    const workingCapital = balanceSheet.totalCurrentAssets - balanceSheet.totalCurrentLiabilities;
    if (balanceSheet.totalAssets > 0 && balanceSheet.totalLiab > 0) {
      altmanZ =
        1.2 * (workingCapital / balanceSheet.totalAssets) +
        1.4 * (balanceSheet.retainedEarnings / balanceSheet.totalAssets) +
        3.3 * (balanceSheet.ebit / balanceSheet.totalAssets) +
        0.6 * (marketCapRaw / balanceSheet.totalLiab) +
        1.0 * (balanceSheet.totalRevenue / balanceSheet.totalAssets);
    }
  }

  const gFcfYield = gradeFcfYield(fcfYieldPct);
  const gPiotroski = gradePiotroski(piotroskiScore, piotroskiMax);
  const gRoic = gradeRoic(roic);
  const gNetDebtEbitda = gradeBySector(
    netDebtToEbitda,
    "netDebtEbitda",
    gicsSector,
    sectorDistributions,
    () => gradeNetDebtToEbitda(netDebtToEbitda),
  );
  const gInterestCoverage = gradeInterestCoverage(interestCoverage);
  const gEvEbitda = gradeBySector(evEbitda, "evEbitda", gicsSector, sectorDistributions, () => gradeEvEbitda(evEbitda));
  // Sector percentile is the primary signal when available; the level+trend heuristic
  // (TTM vs ~5yr average) is the fallback, same pattern as pe/peg/roe/de above.
  const gOperatingMargin = gradeBySector(
    operatingMarginTTM,
    "operatingMargin",
    gicsSector,
    sectorDistributions,
    () => gradeMarginTrend({ label: "Operating margin", ttm: operatingMarginTTM, historical: operatingMargin5Y }),
  );
  const gRevenueCagr = gradeRevenueCagr3y(revenueCagr3y);
  const gAltmanZ = gradeAltmanZ(altmanZ);

  const fcfYieldVal = fcfYieldPct == null ? "—" : `${fmt(fcfYieldPct, 1)}%`;
  const piotroskiVal = piotroskiMax === 0 ? "—" : `${piotroskiScore}/${piotroskiMax}`;
  const roicVal = roic == null ? "—" : `${fmt(roic, 1)}%`;
  const netDebtEbitdaVal = netDebtToEbitda == null ? "—" : `${fmt(netDebtToEbitda, 2)}×`;
  const interestCoverageVal = interestCoverage == null ? "—" : `${fmt(interestCoverage, 1)}×`;
  const evEbitdaVal = evEbitda == null ? "—" : `${fmt(evEbitda, 1)}×`;
  const operatingMarginVal = operatingMarginTTM == null ? "—" : `${fmt(operatingMarginTTM, 1)}%`;
  const revenueCagrVal = revenueCagr3y == null ? "—" : `${fmt(revenueCagr3y, 1)}%`;
  const altmanZVal = altmanZ == null ? "—" : fmt(altmanZ, 2);

  const peVal =
    pe == null ? "—" : pe <= 0 ? "N/M" : `${fmt(pe, 2)}×`;

  const upsideVal =
    upsidePct == null ? "—" : `${upsidePct >= 0 ? "+" : ""}${fmt(upsidePct, 1)}%`;

  const pegVal = peg == null ? "—" : `${fmt(peg, 2)}`;
  const deVal = de == null ? "—" : `${fmt(de, 2)}`;
  const fcfVal =
    fcfTotal == null
      ? "—"
      : `${formatFcf(fcfTotal, profile?.currency ?? "USD")}${fcfPeriod ? ` (${fcfPeriod})` : ""}`;

  const roeVal = roe == null ? "—" : `${fmt(roe, 1)}%`;
  const rsiVal = rsi == null ? "—" : fmt(rsi, 1);
  const momentumVal = momentum12x1 == null ? "—" : `${momentum12x1 >= 0 ? "+" : ""}${fmt(momentum12x1, 1)}%`;
  const betaVal = beta == null ? "—" : fmt(beta, 2);
  const payVal = payoutPct == null ? "—" : `${fmt(payoutPct, 1)}%`;

  const coverageBlurb =
    analystCount != null
      ? ` Covered by ~${analystCount} analyst${analystCount === 1 ? "" : "s"}${
          targetDispersionPct != null ? `, target spread ~${fmt(targetDispersionPct, 0)}% of consensus` : ""
        }.`
      : "";
  const targetBlurb =
    targetMean != null && lastPrice != null
      ? `Consensus ~${profile?.currency ?? ""} ${fmt(targetMean, 2)} vs. spot ${fmt(lastPrice, 2)}.${coverageBlurb}`
      : `Wall Street mean 12‑month price objective vs. current price.${coverageBlurb}`;

  const metrics = [
    buildMetricBlock(
      "pe",
      "P/E ratio",
      "Price to earnings — what you pay per dollar of profit.",
      peVal,
      gPe,
    ),
    buildMetricBlock(
      "target",
      "Industry target price",
      targetBlurb,
      upsideVal === "—" ? "—" : `Imputed upside: ${upsideVal}`,
      gUpside,
    ),
    buildMetricBlock(
      "peg",
      "PEG ratio",
      "P/E adjusted for growth; ~1.0 often read as fair for growers.",
      pegVal,
      gPeg,
    ),
    buildMetricBlock(
      "de",
      "Debt‑to‑equity",
      "Borrowed funds vs. equity — balance‑sheet leverage snapshot.",
      deVal,
      gDe,
    ),
    buildMetricBlock(
      "fcf",
      "Free cash flow",
      "Cash after operations and capex — harder to “adjust” than earnings.",
      fcfVal,
      gFcf,
    ),
    buildMetricBlock(
      "roe",
      "Return on equity",
      "Profit per dollar of shareholder equity — capital efficiency.",
      roeVal,
      gRoe,
    ),
    buildMetricBlock(
      "momentum12x1",
      "12-1 month momentum",
      "Trailing 12mo return excluding the most recent month — standard academic momentum factor.",
      momentumVal,
      gMomentum,
    ),
    buildMetricBlock(
      "rsi",
      "RSI (14)",
      "Momentum: >70 overbought, <30 oversold (rules of thumb). Informational only — not scored.",
      rsiVal,
      gRsi,
    ),
    buildMetricBlock(
      "beta",
      "Beta",
      "Volatility vs. the broad market (≈ S&P 500). 1.2 ⇒ ~20% more volatile.",
      betaVal,
      gBeta,
    ),
    buildMetricBlock(
      "payout",
      "Dividend payout ratio",
      "% of earnings paid as dividends; very high can stress sustainability.",
      payVal,
      gPay,
    ),
    buildMetricBlock(
      "fcfYield",
      "FCF yield",
      "Free cash flow ÷ market cap — cash return you'd theoretically get owning the whole company.",
      fcfYieldVal,
      gFcfYield,
    ),
    buildMetricBlock(
      "piotroski",
      "F-Score (proxy)",
      "Reduced-criteria Piotroski proxy — profitability, trend, leverage, liquidity, efficiency checks.",
      piotroskiVal,
      gPiotroski,
    ),
    buildMetricBlock(
      "roic",
      "ROIC (proxy)",
      "Return on invested capital — Finnhub's ROI metric used as a proxy (see detail).",
      roicVal,
      gRoic,
    ),
    buildMetricBlock(
      "netDebtEbitda",
      "Net debt / EBITDA",
      "Leverage relative to cash earnings — lower means faster payoff capacity.",
      netDebtEbitdaVal,
      gNetDebtEbitda,
    ),
    buildMetricBlock(
      "interestCoverage",
      "Interest coverage",
      "Earnings ÷ interest expense — how comfortably debt service is covered.",
      interestCoverageVal,
      gInterestCoverage,
    ),
    buildMetricBlock(
      "evEbitda",
      "EV / EBITDA",
      "Enterprise value ÷ EBITDA — valuation multiple neutral to capital structure.",
      evEbitdaVal,
      gEvEbitda,
    ),
    buildMetricBlock(
      "operatingMargin",
      "Operating margin (trend)",
      "Operating income ÷ revenue, TTM vs. ~5yr average — profitability level and direction.",
      operatingMarginVal,
      gOperatingMargin,
    ),
    buildMetricBlock(
      "revenueCagr3y",
      "Revenue CAGR (3y)",
      "Compound annual revenue growth over the last 3 years.",
      revenueCagrVal,
      gRevenueCagr,
    ),
    buildMetricBlock(
      "altmanZ",
      "Altman Z-Score",
      "Bankruptcy-risk screen from balance sheet + income statement ratios (1968 formula).",
      altmanZVal,
      gAltmanZ,
    ),
  ];

  if (warnings.length === 0 && !profile?.name && lastPrice == null) {
    warnings.push(warn("no_data", "No data returned — check the symbol/exchange suffix (e.g. 7203.T)."));
  }

  const composite = computeCompositeScore(metrics);

  return {
    symbol,
    name: profile?.name ?? null,
    exchange: profile?.exchange ?? null,
    currency: profile?.currency ?? null,
    lastPrice,
    asOf: new Date().toISOString(),
    metrics,
    warnings,
    resolutionNote: resolutionNote ?? null,
    composite,
    dataSource,
    description: description?.longBusinessSummary ?? null,
    industry: description?.industry ?? null,
    website: description?.website ?? null,
    fullTimeEmployees: description?.fullTimeEmployees ?? null,
    recentNews,
  };
}

function fmt(n: number, d: number) {
  return n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 });
}

function formatFcf(n: number, currency: string) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const denom = abs >= 1e9 ? 1e9 : 1e6;
  const suf = abs >= 1e9 ? "B" : "M";
  return `${sign}${currency} ${fmt(abs / denom, 2)}${suf}`;
}
