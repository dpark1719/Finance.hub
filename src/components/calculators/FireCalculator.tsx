"use client";

import { useMemo } from "react";
import { formatMoney, formatMoney2, fvAfterMonths, monthsToFire } from "@/lib/calculator-math";

export type FireState = {
  fireSavingsStr: string;
  setFireSavingsStr: (v: string) => void;
  fireIncomeStr: string;
  setFireIncomeStr: (v: string) => void;
  fireSaveRate: number;
  setFireSaveRate: (v: number) => void;
  fireReturnStr: string;
  setFireReturnStr: (v: string) => void;
  fireSpendStr: string;
  setFireSpendStr: (v: string) => void;
};

export function FireCalculator(props: FireState) {
  const {
    fireSavingsStr,
    setFireSavingsStr,
    fireIncomeStr,
    setFireIncomeStr,
    fireSaveRate,
    setFireSaveRate,
    fireReturnStr,
    setFireReturnStr,
    fireSpendStr,
    setFireSpendStr,
  } = props;

  const fireSavings = Number(fireSavingsStr) || 0;
  const fireIncome = Number(fireIncomeStr) || 0;
  const fireReturn = Number(fireReturnStr) || 0;
  const fireSpend = Number(fireSpendStr) || 0;

  const fire = useMemo(() => {
    const target = 25 * fireSpend;
    const annualSave = fireIncome * (fireSaveRate / 100);
    const monthlySave = annualSave / 12;
    const months = monthsToFire(fireSavings, monthlySave, fireReturn, target);
    const yearsTo = months === null ? null : months === 0 ? 0 : months / 12;
    const projectedAtFire = months === null ? 0 : fvAfterMonths(fireSavings, monthlySave, fireReturn, months);
    const milestones =
      months === null || months === 0
        ? [{ label: "Start", years: 0, balance: fireSavings }]
        : [0, 0.25, 0.5, 0.75, 1].map((f, i) => {
            const m = Math.round(f * months);
            return {
              label: i === 0 ? "Now" : i === 4 ? "FIRE" : `${Math.round(f * 100)}%`,
              years: m / 12,
              balance: fvAfterMonths(fireSavings, monthlySave, fireReturn, m),
            };
          });
    return { target, monthlySave, months, yearsTo, projectedAtFire, milestones };
  }, [fireSavings, fireIncome, fireSaveRate, fireReturn, fireSpend]);

  return (
    <section className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Inputs</h2>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Current savings ($)</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={fireSavingsStr}
              onChange={(e) => setFireSavingsStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Annual income ($)</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={fireIncomeStr}
              onChange={(e) => setFireIncomeStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="flex justify-between text-sm text-slate-600 dark:text-zinc-400">
              <span>Savings rate</span>
              <span className="font-mono text-slate-900 dark:text-white">{fireSaveRate}%</span>
            </span>
            <input
              type="range"
              min={10}
              max={80}
              value={fireSaveRate}
              onChange={(e) => setFireSaveRate(Number(e.target.value))}
              className="mt-2 w-full accent-blue-600"
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Expected annual return (%)</span>
            <input
              type="number"
              step="0.1"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={fireReturnStr}
              onChange={(e) => setFireReturnStr(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-600 dark:text-zinc-400">Annual spending in retirement ($)</span>
            <input
              type="number"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
              value={fireSpendStr}
              onChange={(e) => setFireSpendStr(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Results</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Target nest egg (25× spending)</dt>
            <dd className="font-mono">${formatMoney(fire.target)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Monthly savings needed (from rate)</dt>
            <dd className="font-mono">${formatMoney2(fire.monthlySave)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-2">
            <dt className="text-slate-600 dark:text-zinc-400">Years to FIRE</dt>
            <dd className="font-mono text-lg font-medium">
              {fire.yearsTo === null ? "—" : fire.yearsTo === 0 ? "0" : fire.yearsTo.toLocaleString(undefined, { maximumFractionDigits: 1 })}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-600 dark:text-zinc-400">Projected portfolio at FIRE</dt>
            <dd className="font-mono text-emerald-700 dark:text-emerald-400">{fire.months===null ? "Unreachable" : "$"+formatMoney(fire.projectedAtFire)}</dd>
          </div>
        </dl>

        {fire.months !== null && (
          <div className="mt-6">
            <h3 className="text-sm font-medium text-slate-700 dark:text-zinc-300">Milestone timeline</h3>
            <ul className="mt-3 space-y-2">
              {fire.milestones.map((m, i) => (
                <li
                  key={i}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/95 dark:bg-zinc-900/40 px-3 py-2 text-sm"
                >
                  <span className="text-slate-600 dark:text-zinc-400">{m.label}</span>
                  <span className="text-slate-500 dark:text-zinc-500">
                    {m.years.toLocaleString(undefined, { maximumFractionDigits: 1 })} yrs
                  </span>
                  <span className="font-mono text-slate-900 dark:text-white">${formatMoney(m.balance)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
