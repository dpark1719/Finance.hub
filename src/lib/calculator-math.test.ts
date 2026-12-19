import { describe, expect, it } from "vitest";
import {
  amortizationYearSlices,
  clamp,
  compoundSeries,
  fvAfterMonths,
  monthsToFire,
  mortgagePayment,
  simulateDebt,
} from "./calculator-math";

describe("clamp", () => {
  it("clamps within bounds", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});

describe("compoundSeries", () => {
  it("starts at year 0 with just the initial balance", () => {
    const series = compoundSeries(1000, 0, 7, 5);
    expect(series[0]).toEqual({ year: 0, balance: 1000, contributions: 1000 });
  });

  it("grows balance faster than contributions when rate > 0", () => {
    const series = compoundSeries(1000, 100, 7, 10);
    const last = series[series.length - 1];
    expect(last.balance).toBeGreaterThan(last.contributions);
  });

  it("balance equals contributions when rate is 0", () => {
    const series = compoundSeries(1000, 100, 0, 5);
    const last = series[series.length - 1];
    expect(last.balance).toBeCloseTo(last.contributions, 5);
  });
});

describe("mortgagePayment", () => {
  it("matches a standard reference value", () => {
    // $400k, 6.5% APR, 30yr — reference ≈ $2,528.27
    expect(mortgagePayment(400000, 6.5, 30)).toBeCloseTo(2528.27, 1);
  });

  it("returns 0 for non-positive principal", () => {
    expect(mortgagePayment(0, 5, 30)).toBe(0);
  });
});

describe("amortizationYearSlices", () => {
  it("front-loads interest — first year interest exceeds last year interest", () => {
    const slices = amortizationYearSlices(400000, 6.5, 30);
    expect(slices.firstYearInterest).toBeGreaterThan(slices.lastYearInterest);
    expect(slices.lastYearPrincipal).toBeGreaterThan(slices.firstYearPrincipal);
  });
});

describe("monthsToFire", () => {
  it("returns 0 when already at or above target", () => {
    expect(monthsToFire(100000, 1000, 7, 50000)).toBe(0);
  });

  it("returns null when contributions are non-positive and short of target", () => {
    expect(monthsToFire(1000, 0, 7, 1_000_000)).toBeNull();
  });

  it("returns a positive month count for a realistic scenario", () => {
    const months = monthsToFire(50000, 2000, 7, 1_000_000);
    expect(months).toBeGreaterThan(0);
  });
});

describe("fvAfterMonths", () => {
  it("matches pv + pmt*months when rate is 0", () => {
    expect(fvAfterMonths(1000, 100, 0, 12)).toBeCloseTo(1000 + 100 * 12, 5);
  });

  it("grows with a positive rate", () => {
    expect(fvAfterMonths(1000, 100, 7, 12)).toBeGreaterThan(1000 + 100 * 12);
  });
});

describe("simulateDebt", () => {
  const debts = [
    { id: "a", name: "Card A", balance: 5000, apr: 24, minPayment: 100 },
    { id: "b", name: "Card B", balance: 2000, apr: 12, minPayment: 50 },
  ];

  it("pays off all debts eventually with a positive extra payment", () => {
    const result = simulateDebt(debts, "avalanche", 200);
    expect(result.months).toBeGreaterThan(0);
    expect(result.months).toBeLessThan(600);
  });

  it("avalanche (highest APR first) pays less total interest than snowball on mixed-APR debts", () => {
    const avalanche = simulateDebt(debts, "avalanche", 200);
    const snowball = simulateDebt(debts, "snowball", 200);
    expect(avalanche.totalInterestPaid).toBeLessThanOrEqual(snowball.totalInterestPaid);
  });

  it("more extra payment never increases payoff time", () => {
    const slow = simulateDebt(debts, "avalanche", 50);
    const fast = simulateDebt(debts, "avalanche", 500);
    expect(fast.months).toBeLessThanOrEqual(slow.months);
  });
});
