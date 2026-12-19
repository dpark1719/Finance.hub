"use client";

import { useMemo } from "react";
import { amortizationYearSlices, clamp, formatMoney, formatMoney2, mortgagePayment } from "@/lib/calculator-math";

export type MortgageState = {
  mHomeStr: string;
  setMHomeStr: (v: string) => void;
  mDownPctStr: string;
  setMDownPctStr: (v: string) => void;
  mRateStr: string;
  setMRateStr: (v: string) => void;
  mTerm: 15 | 30;
  setMTerm: (v: 15 | 30) => void;
};

export function MortgageCalculator(props: MortgageState) {
  const { mHomeStr, setMHomeStr, mDownPctStr, setMDownPctStr, mRateStr, setMRateStr, mTerm, setMTerm } = props;

  const mHome = Number(mHomeStr) || 0;
  const mDownPct = Number(mDownPctStr) || 0;
  const mRate = Number(mRateStr) || 0;

  const mortgage = useMemo(() => {
    const loan = Math.max(0, mHome * (1 - clamp(mDownPct, 0, 100) / 100));
    const payment = mortgagePayment(loan, mRate, mTerm);
    const n = mTerm * 12;
    const totalPayments = payment * n;
    const totalInterest = totalPayments - loan;
    const totalCost = totalPayments + mHome * (mDownPct / 100);
    const slices =
      loan > 0 && mRate >= 0
        ? amortizationYearSlices(loan, mRate, mTerm)
        : { firstYearInterest: 0, firstYearPrincipal: 0, lastYearInterest: 0, lastYearPrincipal: 0 };
    return { loan, payment, totalInterest, totalCost, totalPayments, slices };
  }, [mHome, mDownPct, mRate, mTerm]);

  return (
    <section className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Inputs</h2>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Home price ($)</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={mHomeStr}
              onChange={(e) => setMHomeStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Down payment (%)</span>
            <input
              type="number"
              step="0.1"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={mDownPctStr}
              onChange={(e) => setMDownPctStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Interest rate (%)</span>
            <input
              type="number"
              step="0.01"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={mRateStr}
              onChange={(e) => setMRateStr(e.target.value)}
            />
          </label>
          <fieldset>
            <legend className="text-sm text-slate-600 dark:text-zinc-400">Loan term</legend>
            <div className="mt-2 flex gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="term"
                  checked={mTerm === 15}
                  onChange={() => setMTerm(15)}
                  className="accent-blue-600"
                />
                15 years
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="term"
                  checked={mTerm === 30}
                  onChange={() => setMTerm(30)}
                  className="accent-blue-600"
                />
                30 years
              </label>
            </div>
          </fieldset>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Results</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Loan amount</dt>
            <dd className="font-mono">${formatMoney(mortgage.loan)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Monthly payment</dt>
            <dd className="font-mono text-lg font-medium">${formatMoney2(mortgage.payment)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Total interest</dt>
            <dd className="font-mono">${formatMoney(mortgage.totalInterest)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-600 dark:text-zinc-400">Total cost (loan + down)</dt>
            <dd className="font-mono">${formatMoney(mortgage.totalCost)}</dd>
          </div>
        </dl>

        <div className="mt-6 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4">
          <h3 className="text-sm font-medium text-slate-700 dark:text-zinc-300">Amortization summary</h3>
          <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-zinc-500">First year</p>
              <p className="mt-1 text-slate-600 dark:text-zinc-400">
                Interest: <span className="font-mono text-slate-900 dark:text-white">${formatMoney(mortgage.slices.firstYearInterest)}</span>
              </p>
              <p className="text-slate-600 dark:text-zinc-400">
                Principal: <span className="font-mono text-slate-900 dark:text-white">${formatMoney(mortgage.slices.firstYearPrincipal)}</span>
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-zinc-500">Last year</p>
              <p className="mt-1 text-slate-600 dark:text-zinc-400">
                Interest: <span className="font-mono text-slate-900 dark:text-white">${formatMoney(mortgage.slices.lastYearInterest)}</span>
              </p>
              <p className="text-slate-600 dark:text-zinc-400">
                Principal: <span className="font-mono text-slate-900 dark:text-white">${formatMoney(mortgage.slices.lastYearPrincipal)}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
