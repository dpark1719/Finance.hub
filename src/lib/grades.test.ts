import { describe, expect, it } from "vitest";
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
  gradePe,
  gradePiotroski,
  gradeRevenueCagr3y,
  gradeRoe,
  gradeRoic,
  gradeRsi,
  gradeUpside,
} from "./grades";

describe("gradePe", () => {
  it("returns — for null or non-positive P/E", () => {
    expect(gradePe(null).grade).toBe("—");
    expect(gradePe(0).grade).toBe("—");
    expect(gradePe(-5).grade).toBe("—");
  });

  it("scores a low P/E better than a very high one", () => {
    const low = gradePe(10);
    const high = gradePe(80);
    expect(low.score!).toBeGreaterThan(high.score!);
  });
});

describe("gradeUpside", () => {
  it("returns — when no data", () => {
    expect(gradeUpside(null).grade).toBe("—");
  });

  it("scores higher for more positive imputed upside", () => {
    expect(gradeUpside(30).score!).toBeGreaterThan(gradeUpside(-20).score!);
  });
});

describe("gradeDe / gradeFcf / gradeRoe", () => {
  it("gradeDe returns — for negative D/E", () => {
    expect(gradeDe(-1).grade).toBe("—");
  });

  it("gradeDe scores low leverage better than high leverage", () => {
    expect(gradeDe(0.2).score!).toBeGreaterThan(gradeDe(3).score!);
  });

  it("negative FCF uses the same 38-point F cutoff", () => {
    expect(gradeFcf(-1_000_000, "USD").grade).toBe("F");
  });

  it("gradeFcf grades large positive FCF well", () => {
    expect(gradeFcf(500_000_000, "USD").score!).toBeGreaterThan(70);
  });

  it("grades ROE in percentage points, including low returns", () => {
    expect(gradeRoe(1).grade).toBe("F");
    expect(gradeRoe(15).grade).toBe("B");
  });
});

describe("gradeRsi — demoted to informational only (regression)", () => {
  it("always returns grade — and null score, even at overbought/oversold extremes", () => {
    expect(gradeRsi(85).grade).toBe("—");
    expect(gradeRsi(85).score).toBeNull();
    expect(gradeRsi(10).grade).toBe("—");
    expect(gradeRsi(10).score).toBeNull();
    expect(gradeRsi(50).grade).toBe("—");
  });

  it("still returns a descriptive detail string", () => {
    expect(gradeRsi(85).detail.length).toBeGreaterThan(0);
    expect(gradeRsi(null).detail.length).toBeGreaterThan(0);
  });
});

describe("gradeMomentum12x1", () => {
  it("scores strong positive momentum better than deeply negative momentum", () => {
    expect(gradeMomentum12x1(40).score!).toBeGreaterThan(gradeMomentum12x1(-30).score!);
  });

  it("returns — for null input", () => {
    expect(gradeMomentum12x1(null).grade).toBe("—");
  });
});

describe("gradeBeta / gradePayout", () => {
  it("gradeBeta peaks near beta = 1.0", () => {
    const atOne = gradeBeta(1.0).score!;
    const farFromOne = gradeBeta(2.5).score!;
    expect(atOne).toBeGreaterThan(farFromOne);
  });

  it("gradePayout penalizes payout ratios above ~80%", () => {
    expect(gradePayout(90).score!).toBeLessThan(gradePayout(40).score!);
  });
});

describe("new metrics (Track 2 step 3)", () => {
  it("gradeFcfYield scores higher yield better", () => {
    expect(gradeFcfYield(10).score!).toBeGreaterThan(gradeFcfYield(1).score!);
  });

  it("gradePiotroski reports the reduced-criteria fraction, not a fixed /9 scale", () => {
    const g = gradePiotroski(5, 7);
    expect(g.detail).toContain("5/7");
  });

  it("gradePiotroski returns — when no criteria were computable", () => {
    expect(gradePiotroski(0, 0).grade).toBe("—");
  });

  it("gradeRoic scores higher ROIC better", () => {
    expect(gradeRoic(25).score!).toBeGreaterThan(gradeRoic(2).score!);
  });

  it("gradeNetDebtToEbitda treats net-cash (<=0) as the best case", () => {
    expect(gradeNetDebtToEbitda(-0.5).grade).toBe("A");
  });

  it("gradeNetDebtToEbitda penalizes high leverage", () => {
    expect(gradeNetDebtToEbitda(0.5).score!).toBeGreaterThan(gradeNetDebtToEbitda(6).score!);
  });

  it("gradeInterestCoverage scores comfortable coverage better than thin coverage", () => {
    expect(gradeInterestCoverage(10).score!).toBeGreaterThan(gradeInterestCoverage(0.5).score!);
  });

  it("gradeEvEbitda treats negative/zero as not meaningful", () => {
    expect(gradeEvEbitda(-5).grade).toBe("—");
    expect(gradeEvEbitda(0).grade).toBe("—");
  });

  it("gradeEvEbitda scores a low multiple better than a high one", () => {
    expect(gradeEvEbitda(6).score!).toBeGreaterThan(gradeEvEbitda(35).score!);
  });

  it("gradeMarginTrend rewards expansion and penalizes contraction relative to the historical average", () => {
    const expanding = gradeMarginTrend({ label: "Op margin", ttm: 30, historical: 20 });
    const contracting = gradeMarginTrend({ label: "Op margin", ttm: 20, historical: 30 });
    expect(expanding.score!).toBeGreaterThan(contracting.score!);
  });

  it("gradeRevenueCagr3y scores strong growth better than a decline", () => {
    expect(gradeRevenueCagr3y(25).score!).toBeGreaterThan(gradeRevenueCagr3y(-10).score!);
  });

  it("gradeAltmanZ follows the standard published zones", () => {
    expect(gradeAltmanZ(3.5).grade).toBe("A"); // safe zone
    expect(gradeAltmanZ(1.0).grade).toBe("F"); // distress zone
  });
});

describe("buildMetricBlock", () => {
  it("assembles a MetricBlock from an id/title/subtitle/value/graded result", () => {
    const block = buildMetricBlock("pe", "P/E ratio", "subtitle", "15.0×", gradePe(15));
    expect(block.id).toBe("pe");
    expect(block.value).toBe("15.0×");
    expect(block.grade).toBe(gradePe(15).grade);
  });
});
