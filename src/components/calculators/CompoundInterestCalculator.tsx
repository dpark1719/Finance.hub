"use client";

import { useMemo } from "react";
import { compoundSeries, formatMoney } from "@/lib/calculator-math";

export type CompoundInterestState = {
  ciInitialStr: string;
  setCiInitialStr: (v: string) => void;
  ciMonthlyStr: string;
  setCiMonthlyStr: (v: string) => void;
  ciRateStr: string;
  setCiRateStr: (v: string) => void;
  ciYearsStr: string;
  setCiYearsStr: (v: string) => void;
};

export function CompoundInterestCalculator(props: CompoundInterestState) {
  const { ciInitialStr, setCiInitialStr, ciMonthlyStr, setCiMonthlyStr, ciRateStr, setCiRateStr, ciYearsStr, setCiYearsStr } =
    props;

  const ciInitial = Number(ciInitialStr) || 0;
  const ciMonthly = Number(ciMonthlyStr) || 0;
  const ciRate = Number(ciRateStr) || 0;
  const ciYears = Math.max(0, Number(ciYearsStr) || 0);

  const compound = useMemo(() => {
    const series = compoundSeries(ciInitial, ciMonthly, ciRate, ciYears);
    const last = series[series.length - 1] ?? { balance: ciInitial, contributions: ciInitial };
    return {
      series,
      years: ciYears,
      final: last.balance,
      totalContrib: last.contributions,
      totalInterest: last.balance - last.contributions,
    };
  }, [ciInitial, ciMonthly, ciRate, ciYears]);

  const compoundChart = useMemo(() => {
    const { series, years } = compound;
    if (years <= 0) return null;
    const w = 400;
    const h = 200;
    const pad = { t: 12, r: 12, b: 28, l: 12 };
    const innerW = w - pad.l - pad.r;
    const innerH = h - pad.t - pad.b;
    const maxY = Math.max(...series.map((s) => Math.max(s.balance, s.contributions)), 1);
    const maxX = Math.max(years, 1);
    const sx = (x: number) => pad.l + (x / maxX) * innerW;
    const sy = (y: number) => pad.t + innerH - (y / maxY) * innerH;

    const bottom = pad.t + innerH;
    const balancePts = series.map((s) => `${sx(s.year)},${sy(s.balance)}`).join(" ");
    const contribPts = series.map((s) => `${sx(s.year)},${sy(s.contributions)}`).join(" ");
    const balanceEdge = balancePts.replace(/ /g, " L ");
    const areaPath = `M ${sx(0)},${bottom} L ${balanceEdge} L ${sx(maxX)},${bottom} Z`;

    return { w, h, balancePts, contribPts, areaPath, maxY, maxX, sx, sy, pad };
  }, [compound]);

  return (
    <section className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Inputs</h2>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Initial amount ($)</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={ciInitialStr}
              onChange={(e) => setCiInitialStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Monthly contribution ($)</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={ciMonthlyStr}
              onChange={(e) => setCiMonthlyStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Annual interest rate (%)</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={ciRateStr}
              onChange={(e) => setCiRateStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Years</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={ciYearsStr}
              onChange={(e) => setCiYearsStr(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Results</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-1">
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Final balance</dt>
            <dd className="font-mono text-lg font-medium">${formatMoney(compound.final)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Total contributions</dt>
            <dd className="font-mono">${formatMoney(compound.totalContrib)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-600 dark:text-zinc-400">Total interest earned</dt>
            <dd className="font-mono text-emerald-700 dark:text-emerald-400">${formatMoney(compound.totalInterest)}</dd>
          </div>
        </dl>

        {compoundChart && compound.years > 0 && (
          <div className="mt-6">
            <p className="text-sm text-slate-600 dark:text-zinc-400">Growth over time</p>
            <svg
              viewBox={`0 0 ${compoundChart.w} ${compoundChart.h}`}
              className="mt-2 h-auto w-full max-w-full text-slate-500 dark:text-zinc-400"
              role="img"
              aria-label="Balance and contributions by year"
            >
              <defs>
                <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgb(37 99 235)" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="rgb(37 99 235)" stopOpacity="0.05" />
                </linearGradient>
              </defs>
              <path d={compoundChart.areaPath} fill="url(#balGrad)" stroke="none" />
              <polyline fill="none" stroke="rgb(37 99 235)" strokeWidth="2" points={compoundChart.balancePts} />
              <polyline
                fill="none"
                className="stroke-slate-400 dark:stroke-zinc-400"
                strokeWidth="1.5"
                strokeDasharray="4 3"
                points={compoundChart.contribPts}
              />
              <text x={compoundChart.pad.l} y={compoundChart.h - 6} fill="currentColor" fontSize="10">
                0
              </text>
              <text
                x={compoundChart.w - compoundChart.pad.r - 20}
                y={compoundChart.h - 6}
                fill="currentColor"
                fontSize="10"
                textAnchor="end"
              >
                {compound.years} yr
              </text>
            </svg>
            <div className="mt-2 flex gap-4 text-xs text-slate-500 dark:text-zinc-500">
              <span className="flex items-center gap-1">
                <span className="inline-block h-0.5 w-6 bg-blue-600" /> Balance
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-0.5 w-6 border-t border-dashed border-slate-300 dark:border-zinc-500" /> Contributions
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
