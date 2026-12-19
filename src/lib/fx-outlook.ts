const DAY = 86400000;
export const STEP = 20;

// Use non-overlapping windows. Compare each prediction with the next observed
// window using only information available at its start.
export function outlook(dates: string[], values: number[], now = Date.now()) {
  if (dates.length !== values.length || dates.length < 31 * STEP + 1)
    return null;
  const end = dates.length - 1;
  const age = now - Date.parse(dates[end]);
  if (!Number.isFinite(age) || age < -DAY || age > 5 * DAY) return null;
  const returns: number[] = [];
  for (let i = end; i >= STEP; i -= STEP) {
    const days = (Date.parse(dates[i]) - Date.parse(dates[i - STEP])) / DAY;
    if (!(days >= STEP && days <= 38)) continue;
    if (
      ![values[i], values[i - STEP]].every((x) => Number.isFinite(x) && x > 0)
    )
      continue;
    returns.unshift(values[i] / values[i - STEP] - 1);
  }
  if (
    returns.length < 30 ||
    !(values[end] > 0) ||
    !Number.isFinite(values[end])
  )
    return null;
  const quantile = (data: number[], p: number) => {
    const sorted = [...data].sort((a, b) => a - b);
    const k = p * (sorted.length - 1);
    return (
      sorted[Math.floor(k)] +
      (k % 1) * (sorted[Math.ceil(k)] - sorted[Math.floor(k)])
    );
  };
  let flatError = 0,
    medianError = 0;
  for (let i = 20; i < returns.length; i++) {
    flatError += Math.abs(returns[i]);
    medianError += Math.abs(returns[i] - quantile(returns.slice(0, i), 0.5));
  }
  const tests = returns.length - 20;
  const spot = values[end];
  const median = quantile(returns, 0.5);
  const useMedian = medianError < flatError;
  return {
    date: dates[end],
    spot,
    tests,
    n: returns.length,
    useMedian,
    central: spot * (1 + (useMedian ? median : 0)),
    low: spot * (1 + quantile(returns, 0.1)),
    high: spot * (1 + quantile(returns, 0.9)),
    medianError: (100 * medianError) / tests,
    flatError: (100 * flatError) / tests,
  };
}
