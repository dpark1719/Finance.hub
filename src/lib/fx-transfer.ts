/** Compare hypothetical transfers with equal fees, in units of the base currency.
 * The historical scenario rates are inputs, never a guaranteed forecast. */
export function transferScenario(amount: number, fee: number, spreadPct: number, rates: { spot: number; low: number; central: number; high: number }) {
  if (![amount, fee, spreadPct, rates.spot, rates.low, rates.central, rates.high].every(Number.isFinite) ||
      amount <= 0 || fee < 0 || fee >= amount || spreadPct < 0 || spreadPct >= 100 ||
      Math.min(rates.spot, rates.low, rates.central, rates.high) <= 0 || rates.low > rates.high) return null;
  const net = (amount - fee) * (1 - spreadPct / 100);
  const now = net * rates.spot;
  return { now, low: net * rates.low, central: net * rates.central, high: net * rates.high,
    downside: net * rates.low - now, upside: net * rates.high - now };
}
