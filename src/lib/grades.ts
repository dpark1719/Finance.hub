import type { LetterGrade, MetricBlock } from "@/types/report";

function letterFromScore(score: number | null | undefined): LetterGrade {
  if (score == null || Number.isNaN(score)) return "—";
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

function fmtNum(n: number, digits = 2): string {
  return n.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

function fmtPct(n: number, digits = 1): string {
  return `${fmtNum(n, digits)}%`;
}

/** P/E: positive earnings — moderate multiples score better in a simple value lens; very high penalized. */
export function gradePe(pe: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (pe == null) return { grade: "—", score: null, detail: "No trailing P/E available (may be unprofitable or data gap)." };
  if (pe <= 0) return { grade: "—", score: null, detail: "Negative or zero earnings — P/E is not a meaningful valuation yardstick here." };
  let score: number;
  if (pe < 12) score = 72;
  else if (pe < 18) score = 85;
  else if (pe < 28) score = 68;
  else if (pe < 45) score = 52;
  else score = 35;
  return {
    grade: letterFromScore(score),
    score,
    detail:
      pe < 18
        ? "Below ~18× trailing earnings often reads as modest or value-tilted vs. the broad market (context: growth and quality still matter)."
        : pe < 28
          ? "Near a typical “fair” range for many blue chips; compare to peers and growth."
          : "Elevated multiple — you are paying more per dollar of current earnings; needs strong growth or quality to justify.",
  };
}

/** Imputed upside from consensus target vs spot. */
export function gradeUpside(pct: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (pct == null) return { grade: "—", score: null, detail: "No consensus target or price available." };
  let score: number;
  if (pct >= 25) score = 88;
  else if (pct >= 12) score = 76;
  else if (pct >= 0) score = 62;
  else if (pct >= -12) score = 48;
  else score = 32;
  const g = letterFromScore(score);
  const detail =
    pct >= 0
      ? `Street’s mean target implies ~${fmtPct(pct)} headroom to the 12‑month benchmark (targets can be stale or optimistic).`
      : `Price sits ~${fmtPct(Math.abs(pct))} above the mean target — analysts collectively see less near‑term upside at current levels.`;
  return { grade: g, score, detail };
}

/** PEG ~1.0 often cited as “fair” for growers. */
export function gradePeg(peg: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (peg == null || peg <= 0) {
    return { grade: "—", score: null, detail: "PEG unavailable — need P/E and earnings growth; not computable for all names." };
  }
  let score: number;
  if (peg >= 0.7 && peg <= 1.2) score = 88;
  else if (peg <= 1.6) score = 72;
  else if (peg <= 2.2) score = 55;
  else score = 38;
  return {
    grade: letterFromScore(score),
    score,
    detail:
      peg <= 1.2
        ? "PEG near 1.0 suggests the multiple is roughly in line with growth — classic rule‑of‑thumb territory."
        : peg <= 2
          ? "Somewhat rich vs. growth: paying a noticeable premium per unit of expected EPS growth."
          : "High PEG — multiple is steep relative to growth assumptions (verify sustainability).",
  };
}

/** Lower D/E often safer outside financials; heuristic only. */
export function gradeDe(de: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (de == null || de < 0) {
    return { grade: "—", score: null, detail: "Debt‑to‑equity not available; some sectors report differently." };
  }
  let score: number;
  if (de < 0.35) score = 86;
  else if (de < 0.85) score = 72;
  else if (de < 1.5) score = 58;
  else if (de < 2.5) score = 45;
  else score = 30;
  return {
    grade: letterFromScore(score),
    score,
    detail:
      de < 0.85
        ? "Leverage looks moderate by this simple lens — less reliance on borrowed money vs. equity."
        : de < 1.5
          ? "Meaningful but not extreme debt load; pair with interest coverage and cash flows."
          : "High D/E — balance sheet stress risk rises if rates, margins, or refinancing bite.",
  };
}

export function gradeFcf(
  fcf: number | null,
  currency: string | null,
): { grade: LetterGrade; score: number | null; detail: string } {
  if (fcf == null) {
    return { grade: "—", score: null, detail: "Free cash flow not extracted from statements — try another exchange or filing lag." };
  }
  const sym = currency ?? "USD";
  const abs = Math.abs(fcf);
  const mag = abs >= 1e9 ? `${fmtNum(abs / 1e9, 2)}B ${sym}` : `${fmtNum(abs / 1e6, 2)}M ${sym}`;
  if (fcf > 0) {
    const score = abs >= 50e6 ? 84 : 72;
    return {
      grade: letterFromScore(score),
      score,
      detail: `Positive FCF (~${mag}) — cash left after capex; supports dividends, buybacks, and resilience.`,
    };
  }
  return {
    grade: "F",
    score: 38,
    detail: `Negative FCF (~${mag}) — cash consumed after investments; can make sense for growth capex but tightens dividend headroom.`,
  };
}

export function gradeRoe(roe: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (roe == null) return { grade: "—", score: null, detail: "ROE not reported for this symbol." };
  const r = roe; // adapters provide percentage points, including low and negative ROE
  let score: number;
  if (r >= 20) score = 90;
  else if (r >= 15) score = 78;
  else if (r >= 10) score = 62;
  else if (r >= 5) score = 45;
  else score = 28;
  return {
    grade: letterFromScore(score),
    score,
    detail:
      r >= 15
        ? "Strong profit generation on shareholder equity — efficiency looks solid (watch leverage distortions)."
        : r >= 10
          ? "Respectable but not elite ROE vs. large‑cap peers."
          : "Weak ROE — low bang per buck of book equity unless cyclical trough or one‑offs.",
  };
}

/** RSI 14: user framing — extremes flag overbought/oversold. */
/**
 * RSI is demoted to informational-only (no grade/score) — REVIEW.md flagged it as a
 * weak momentum signal at this horizon and asked to either replace it or keep it
 * ungraded; 12-1 month momentum (gradeMomentum12x1) is the scored replacement.
 */
export function gradeRsi(rsi: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (rsi == null) return { grade: "—", score: null, detail: "RSI could not be computed (insufficient history or API limit)." };
  const detail =
    rsi >= 70
      ? "Above 70 — classic “overbought” territory (momentum hot; not a timing guarantee). Informational only — see 12-1 month momentum for the scored signal."
      : rsi <= 30
        ? "Below 30 — “oversold” by this rule; contrarians watch for stabilization (not automatic buy). Informational only — see 12-1 month momentum for the scored signal."
        : "Between 30 and 70 — momentum not at typical extremes. Informational only — see 12-1 month momentum for the scored signal.";
  return { grade: "—", score: null, detail };
}

/** 12-1 month momentum — standard academic momentum factor (Jegadeesh-Titman), excludes
 * the most recent month to avoid short-term reversal. Higher is better. */
export function gradeMomentum12x1(pct: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (pct == null) return { grade: "—", score: null, detail: "12-1 month momentum unavailable — needs ~12 months of price history." };
  let score: number;
  if (pct >= 30) score = 88;
  else if (pct >= 10) score = 74;
  else if (pct >= -5) score = 55;
  else if (pct >= -20) score = 38;
  else score = 22;
  return {
    grade: letterFromScore(score),
    score,
    detail: `${pct >= 0 ? "+" : ""}${fmtPct(pct)} over the trailing 12 months, excluding the most recent month (academic momentum factor) — ${pct >= 10 ? "strong recent trend" : pct >= -5 ? "roughly flat trend" : "weak/negative trend"}.`,
  };
}

/** Beta: informational grade centers near market beta 1.0 */
export function gradeBeta(beta: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (beta == null || beta <= 0) {
    return { grade: "—", score: null, detail: "Beta not available — likely data gap for this listing." };
  }
  const diff = Math.abs(beta - 1);
  const score = Math.max(40, Math.round(85 - diff * 55));
  const detail =
    beta > 1.15
      ? `Beta ${fmtNum(beta, 2)} — materially more volatile than the broad market (rough S&P 500 guide).`
      : beta < 0.85
        ? `Beta ${fmtNum(beta, 2)} — typically less jumpy than the market on average (defensive tilt).`
        : `Beta ${fmtNum(beta, 2)} — close to market‑like volatility.`;
  return { grade: letterFromScore(score), score, detail };
}

export function gradeFearGreed(
  score: number | null,
  label: string | null,
): { grade: LetterGrade; detail: string; scoreN: number | null } {
  if (score == null) {
    return {
      grade: "—",
      detail: "Macro sentiment index unavailable (network or upstream change).",
      scoreN: null,
    };
  }
  const inv = 100 - score;
  const grade = letterFromScore(inv);
  const lbl = label ? ` (${label})` : "";
  const detail =
    score <= 25
      ? `Reading ~${fmtNum(score, 0)}${lbl} — “Extreme Fear” regime: contrarians note history of better forward returns from panic (not advice).`
      : score >= 75
        ? `Reading ~${fmtNum(score, 0)}${lbl} — “Extreme Greed”: euphoria risk; many investors get more cautious here.`
        : `Reading ~${fmtNum(score, 0)}${lbl} — mid‑range sentiment; neither panic nor euphoria by this gauge.`;
  return { grade, detail, scoreN: inv };
}

export function gradePayout(payoutPct: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (payoutPct == null) {
    return { grade: "—", score: null, detail: "Payout ratio unknown — may be non‑dividend stock or missing EPS/dividend data." };
  }
  let score: number;
  if (payoutPct <= 0) score = 70;
  else if (payoutPct < 50) score = 82;
  else if (payoutPct <= 70) score = 68;
  else if (payoutPct <= 80) score = 48;
  else score = 28;
  const detail =
    payoutPct <= 0
      ? "No dividend payout — growth or cash retention focus."
      : payoutPct > 80
        ? `~${fmtPct(payoutPct)} of earnings paid out — >75–80% often raises sustainability questions if earnings dip.`
        : `~${fmtPct(payoutPct)} payout — monitor coverage and FCF if dividends matter to you.`;
  return { grade: letterFromScore(score), score, detail };
}

/** FCF / market cap. Higher is better — cash generation relative to what you'd pay for the whole company. */
export function gradeFcfYield(pct: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (pct == null) return { grade: "—", score: null, detail: "FCF yield unavailable — needs both free cash flow and market cap." };
  let score: number;
  if (pct >= 8) score = 90;
  else if (pct >= 5) score = 76;
  else if (pct >= 2) score = 60;
  else if (pct >= 0) score = 45;
  else score = 25;
  return {
    grade: letterFromScore(score),
    score,
    detail:
      pct >= 5
        ? `~${fmtPct(pct)} FCF yield — strong cash generation relative to market cap.`
        : pct >= 0
          ? `~${fmtPct(pct)} FCF yield — modest cash generation relative to price paid.`
          : `~${fmtPct(pct)} FCF yield — cash consumed, not generated, relative to market cap.`,
  };
}

/**
 * Piotroski F-Score, reduced-criteria proxy: Finnhub's free-tier metric bag has no
 * operating cash flow or share-count-change data, so the classic 9-point test (CFO>0,
 * no share dilution) is not computable here. This scores the N criteria that ARE
 * derivable (profitability, ROA trend, leverage trend, liquidity trend, margin trend,
 * asset-turnover trend) out of that reduced total — not the full published scale.
 */
export function gradePiotroski(
  score: number,
  maxPossible: number,
): { grade: LetterGrade; score: number | null; detail: string } {
  if (maxPossible <= 0) return { grade: "—", score: null, detail: "F-Score inputs unavailable." };
  const pct = (score / maxPossible) * 100;
  return {
    grade: letterFromScore(pct),
    score: Math.round(pct),
    detail: `${score}/${maxPossible} criteria passed (reduced-criteria proxy — Finnhub's free tier lacks operating cash flow and share-count data needed for the full 9-point Piotroski test).`,
  };
}

/** ROIC proxy — Finnhub's free tier has no NOPAT/invested-capital breakdown, so this
 * uses Finnhub's own "roiTTM" field (a related but not identical return metric). */
export function gradeRoic(roicPct: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (roicPct == null) return { grade: "—", score: null, detail: "ROIC proxy unavailable for this symbol." };
  let score: number;
  if (roicPct >= 20) score = 90;
  else if (roicPct >= 12) score = 76;
  else if (roicPct >= 6) score = 58;
  else if (roicPct >= 0) score = 42;
  else score = 25;
  return {
    grade: letterFromScore(score),
    score,
    detail: `~${fmtPct(roicPct)} — Finnhub's ROI metric used as a ROIC proxy (not the textbook NOPAT/invested-capital formula; free tier lacks that breakdown).`,
  };
}

/** (Total debt − cash) / EBITDA, derived from enterprise value and EV/EBITDA. Lower is safer. */
export function gradeNetDebtToEbitda(ratio: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (ratio == null) return { grade: "—", score: null, detail: "Net debt/EBITDA unavailable — needs enterprise value and EBITDA." };
  let score: number;
  if (ratio <= 0) score = 92;
  else if (ratio < 1) score = 85;
  else if (ratio < 2) score = 70;
  else if (ratio < 3.5) score = 54;
  else if (ratio < 5) score = 38;
  else score = 22;
  return {
    grade: letterFromScore(score),
    score,
    detail:
      ratio <= 0
        ? "Net cash position — more cash than debt, by this estimate."
        : `~${fmtNum(ratio, 2)}× net debt to EBITDA — ${ratio < 2 ? "manageable leverage" : ratio < 3.5 ? "moderate leverage, watch refinancing risk" : "high leverage relative to cash earnings"}.`,
  };
}

/** EBIT (or a proxy) / interest expense. Higher is safer. */
export function gradeInterestCoverage(x: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (x == null) return { grade: "—", score: null, detail: "Interest coverage unavailable for this symbol." };
  let score: number;
  if (x >= 8) score = 90;
  else if (x >= 4) score = 76;
  else if (x >= 2) score = 58;
  else if (x >= 1) score = 40;
  else score = 20;
  return {
    grade: letterFromScore(score),
    score,
    detail: `~${fmtNum(x, 1)}× — earnings cover interest expense ${x >= 4 ? "comfortably" : x >= 1 ? "narrowly" : "insufficiently (relying on refinancing or reserves)"}.`,
  };
}

/** EV/EBITDA — like P/E but capital-structure-neutral. Lower is cheaper. */
export function gradeEvEbitda(x: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (x == null || x <= 0) return { grade: "—", score: null, detail: "EV/EBITDA unavailable or not meaningful (negative EBITDA)." };
  let score: number;
  if (x < 8) score = 85;
  else if (x < 14) score = 70;
  else if (x < 20) score = 55;
  else if (x < 30) score = 40;
  else score = 25;
  return {
    grade: letterFromScore(score),
    score,
    detail: `${fmtNum(x, 1)}× EV/EBITDA — ${x < 14 ? "modest vs. typical market multiples" : x < 20 ? "middling, near typical market levels" : "elevated, priced for continued strong growth"} (capital-structure-neutral vs. P/E).`,
  };
}

export type MarginTrendInput = { label: string; ttm: number | null; historical: number | null };

/** Margin level (rough absolute bands, metric-agnostic) plus a trend adjustment (TTM vs ~5yr avg). */
export function gradeMarginTrend(m: MarginTrendInput): { grade: LetterGrade; score: number | null; detail: string } {
  if (m.ttm == null) return { grade: "—", score: null, detail: `${m.label} unavailable for this symbol.` };
  let base: number;
  if (m.ttm >= 40) base = 82;
  else if (m.ttm >= 20) base = 68;
  else if (m.ttm >= 10) base = 54;
  else if (m.ttm >= 0) base = 40;
  else base = 20;

  let trendNote = "trend not available";
  if (m.historical != null) {
    const delta = m.ttm - m.historical;
    if (delta > 1) {
      base = Math.min(100, base + 10);
      trendNote = `expanding vs. its ~5yr average (${fmtPct(m.historical)})`;
    } else if (delta < -1) {
      base = Math.max(0, base - 10);
      trendNote = `contracting vs. its ~5yr average (${fmtPct(m.historical)})`;
    } else {
      trendNote = `stable vs. its ~5yr average (${fmtPct(m.historical)})`;
    }
  }

  return {
    grade: letterFromScore(base),
    score: Math.round(base),
    detail: `${fmtPct(m.ttm)} TTM, ${trendNote}.`,
  };
}

/** 3-year revenue CAGR. Higher is better. */
export function gradeRevenueCagr3y(pct: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (pct == null) return { grade: "—", score: null, detail: "3-year revenue CAGR unavailable for this symbol." };
  let score: number;
  if (pct >= 20) score = 90;
  else if (pct >= 10) score = 76;
  else if (pct >= 5) score = 60;
  else if (pct >= 0) score = 44;
  else score = 25;
  return {
    grade: letterFromScore(score),
    score,
    detail: `~${fmtPct(pct)} revenue CAGR over 3 years — ${pct >= 10 ? "strong sustained top-line growth" : pct >= 0 ? "modest growth" : "revenue has been shrinking"}.`,
  };
}

/** Altman Z-Score (original 1968 public-manufacturer formula). Standard published zones. */
export function gradeAltmanZ(z: number | null): { grade: LetterGrade; score: number | null; detail: string } {
  if (z == null) return { grade: "—", score: null, detail: "Altman Z-Score unavailable — needs a full balance sheet + income statement snapshot." };
  let score: number;
  if (z > 2.99) score = 85;
  else if (z > 1.81) score = 55;
  else score = 25;
  const zone = z > 2.99 ? "“safe” zone" : z > 1.81 ? "“grey” zone" : "“distress” zone";
  return {
    grade: letterFromScore(score),
    score,
    detail: `Z=${fmtNum(z, 2)} — ${zone} by the original Altman formula (built for public manufacturers; treat as a rough screen, not a verdict, for other sectors).`,
  };
}

export function buildMetricBlock(
  id: string,
  title: string,
  subtitle: string,
  value: string,
  graded: { grade: LetterGrade; score?: number | null; detail: string },
): MetricBlock {
  return {
    id,
    title,
    subtitle,
    value,
    grade: graded.grade,
    score: graded.score ?? undefined,
    detail: graded.detail,
  };
}
