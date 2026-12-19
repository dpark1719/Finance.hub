/**
 * Pure calculation functions shared by the calculator tabs in
 * src/app/calculators/page.tsx — extracted so they're independently testable and the
 * page component isn't the only place this math lives (REVIEW.md code-health note on
 * the page's size).
 */

export function formatMoney(n: number): string {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function formatMoney2(n: number): string {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

// --- Compound Interest ---

export function compoundSeries(
  initial: number,
  monthly: number,
  annualPct: number,
  years: number,
): { year: number; balance: number; contributions: number }[] {
  const y = Math.max(0, Math.floor(years));
  const r = annualPct / 100 / 12;
  const out: { year: number; balance: number; contributions: number }[] = [];
  for (let yr = 0; yr <= y; yr++) {
    const m = yr * 12;
    const contrib = initial + monthly * m;
    let bal: number;
    if (r === 0) {
      bal = contrib;
    } else {
      const growth = (1 + r) ** m;
      bal = initial * growth + monthly * ((growth - 1) / r);
    }
    out.push({ year: yr, balance: bal, contributions: contrib });
  }
  return out;
}

// --- Mortgage ---

export function mortgagePayment(
  principal: number,
  annualPct: number,
  years: number,
): number {
  const n = years * 12;
  const r = annualPct / 100 / 12;
  if (principal <= 0) return 0;
  if (n <= 0) return principal;
  if (r === 0) return principal / n;
  return (principal * (r * (1 + r) ** n)) / ((1 + r) ** n - 1);
}

export function amortizationYearSlices(
  principal: number,
  annualPct: number,
  yearsLoan: number,
): {
  firstYearInterest: number;
  firstYearPrincipal: number;
  lastYearInterest: number;
  lastYearPrincipal: number;
} {
  const n = yearsLoan * 12;
  const r = annualPct / 100 / 12;
  let bal = principal;
  let firstInterest = 0;
  let firstPrincipal = 0;
  let lastInterest = 0;
  let lastPrincipal = 0;

  for (let month = 1; month <= n; month++) {
    const interest = bal * r;
    const payment = mortgagePayment(principal, annualPct, yearsLoan);
    const principalPart = payment - interest;
    bal -= principalPart;

    if (month <= 12) {
      firstInterest += interest;
      firstPrincipal += principalPart;
    }
    if (month > n - 12) {
      lastInterest += interest;
      lastPrincipal += principalPart;
    }
  }

  return {
    firstYearInterest: firstInterest,
    firstYearPrincipal: firstPrincipal,
    lastYearInterest: lastInterest,
    lastYearPrincipal: lastPrincipal,
  };
}

// --- FIRE ---

export function monthsToFire(
  pv: number,
  pmt: number,
  annualPct: number,
  target: number,
): number | null {
  if (target <= 0) return 0;
  if (pv >= target) return 0;
  const r = annualPct / 100 / 12;
  if (![pv,pmt,r,target].every(Number.isFinite) || pv<0 || pmt<0 || r<=-1) return null;
  if (r===0) return pmt>0 ? Math.ceil((target-pv)/pmt) : null;
  if (pv*r+pmt<=0 || target*r+pmt<=0) return null;
  const months = Math.log((target*r+pmt)/(pv*r+pmt))/Math.log1p(r);
  return Number.isFinite(months) ? Math.ceil(months) : null;
}

export function fvAfterMonths(
  pv: number,
  pmt: number,
  annualPct: number,
  months: number,
): number {
  const m = Math.max(0, months);
  const r = annualPct / 100 / 12;
  if (r === 0) return pv + pmt * m;
  const growth = (1 + r) ** m;
  return pv * growth + pmt * ((growth - 1) / r);
}

// --- Debt ---

export interface DebtRowNumeric {
  id: string;
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
}

export function simulateDebt(
  debts: DebtRowNumeric[],
  strategy: "avalanche" | "snowball",
  extraMonthly: number,
): { months: number; totalInterestPaid: number; paidOff:boolean } {
  const state = debts.map((d) => ({
    id: d.id,
    balance: Math.max(0, d.balance),
    apr: d.apr,
    minPayment: Math.max(0, d.minPayment),
  }));

  const budget = state.reduce((total,d)=>total+(d.balance>0 ? d.minPayment:0),Math.max(0,extraMonthly));
  let totalInterestPaid = 0;
  let months = 0;
  const maxMonths = 600;

  while (state.some((d) => d.balance > 0.01) && months < maxMonths) {
    months++;
    let extra=budget;

    for (const d of state) {
      if (d.balance <= 0) continue;
      const interest = d.balance * (d.apr / 100 / 12);
      d.balance += interest;
      totalInterestPaid += interest;
    }

    for (const d of state) {
      if (d.balance <= 0) continue;
      const pay = Math.min(d.minPayment, d.balance);
      extra -= pay;
      d.balance -= pay;
    }


    const active = state.filter((d) => d.balance > 0.01);
    const order =
      strategy === "avalanche"
        ? [...active].sort((a, b) => b.apr - a.apr)
        : [...active].sort((a, b) => a.balance - b.balance);

    for (const target of order) {
      if (extra <= 0) break;
      const d = state.find((x) => x.id === target.id);
      if (!d || d.balance <= 0) continue;
      const pay = Math.min(extra, d.balance);
      d.balance -= pay;
      extra -= pay;
    }
  }

  return { months, totalInterestPaid, paidOff:state.every(d=>d.balance<=0.01) };
}
