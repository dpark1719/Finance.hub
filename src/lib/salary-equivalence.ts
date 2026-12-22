import { computeBudget, stateCovered, type CityData } from "./lifestyle-data";

/** Smallest whole annual USD salary preserving the current monthly after-essential
 * balance, with the destination's standard modeled costs. Never estimate missing tax. */
export function equivalentSalary(city: CityData, household: number, balance: number) {
  if (!stateCovered(city) || !Number.isFinite(balance) || balance < 0 ||
      !Number.isInteger(household) || household < 1 || household > 6) return null;
  const target = Math.ceil(balance);
  let lo = 0, hi = 100_000_000;
  const evaluate = (salary: number) => computeBudget(city, salary, household);
  if (evaluate(hi).afterEssentials < target) return null;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (evaluate(mid).afterEssentials >= target) hi = mid;
    else lo = mid + 1;
  }
  const budget = evaluate(lo);
  return { salary: lo, monthlyNet: budget.monthlyNet, essentials: budget.totalEssentials, balance: budget.afterEssentials };
}
