import type { CompositeScore, LetterGrade, MetricBlock, Pillar } from "@/types/report";

/**
 * Metric ids that feed each pillar. Deliberately thin for now — RSI (timing signal,
 * not a fundamental) and Fear & Greed (market-wide, not stock-specific — see REVIEW.md's
 * plan to relocate it to the home dashboard) are excluded from every pillar. Growth is
 * the thinnest pillar until revenue CAGR / margin-trend metrics land (REVIEW.md Track 2
 * step 3); it leans on PEG and analyst upside as growth proxies in the meantime.
 */
const PILLAR_METRICS: Record<Pillar, string[]> = {
  value: ["pe", "evEbitda"],
  growth: ["peg", "target", "revenueCagr3y", "momentum12x1"],
  quality: ["roe", "fcf", "roic", "operatingMargin", "piotroski"],
  safety: ["de", "beta", "payout", "netDebtEbitda", "interestCoverage", "altmanZ"],
};

const PILLAR_LABEL: Record<Pillar, string> = {
  value: "Value",
  growth: "Growth",
  quality: "Quality",
  safety: "Safety",
};

function letterFromScore(score: number): LetterGrade {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

/**
 * Equal-weighted (25% each) Value/Quality/Growth/Safety composite from already-graded
 * metric scores (0-100, sector-relative where available — see sector-grading.ts).
 * Pillars with zero available metrics are excluded and the remaining pillars'
 * weights are renormalized, rather than treating a missing pillar as a zero.
 * Owner-flagged as an adjustable starting weighting, not a fixed formula.
 */
export function computeCompositeScore(metrics: MetricBlock[]): CompositeScore | null {
  const byId = new Map(metrics.map((m) => [m.id, m]));

  const pillars = {} as CompositeScore["pillars"];
  const availablePillarScores: number[] = [];

  for (const pillar of Object.keys(PILLAR_METRICS) as Pillar[]) {
    const ids = PILLAR_METRICS[pillar];
    const scores = ids
      .map((id) => byId.get(id)?.score)
      .filter((s): s is number => typeof s === "number" && Number.isFinite(s));

    const pillarScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    pillars[pillar] = { label: PILLAR_LABEL[pillar], score: pillarScore, metricCount: scores.length };
    if (pillarScore != null) availablePillarScores.push(pillarScore);
  }

  if (availablePillarScores.length === 0) return null;

  const score = Math.round(
    availablePillarScores.reduce((a, b) => a + b, 0) / availablePillarScores.length,
  );

  return { score, grade: letterFromScore(score), pillars };
}
