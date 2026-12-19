"use client";

import { useMemo } from "react";
import { formatMoney, simulateDebt, type DebtRowNumeric } from "@/lib/calculator-math";

export type DebtRow = { id: string; name: string; balanceStr: string; aprStr: string; minPaymentStr: string };

export type DebtPayoffState = {
  debts: DebtRow[];
  setDebts: (v: DebtRow[] | ((prev: DebtRow[]) => DebtRow[])) => void;
  debtExtra: number;
  setDebtExtra: (v: number) => void;
};

export function DebtPayoffCalculator(props: DebtPayoffState) {
  const { debts, setDebts, debtExtra, setDebtExtra } = props;

  const debtCompare = useMemo(() => {
    const parsed: DebtRowNumeric[] = debts.map((d) => ({
      id: d.id,
      name: d.name,
      balance: Number(d.balanceStr) || 0,
      apr: Number(d.aprStr) || 0,
      minPayment: Number(d.minPaymentStr) || 0,
    }));
    const av = simulateDebt(parsed, "avalanche", debtExtra);
    const sn = simulateDebt(parsed, "snowball", debtExtra);
    return { avalanche: av, snowball: sn };
  }, [debts, debtExtra]);

  return (
    <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start">
      <div className="min-w-0 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Debts</h2>
        <div className="mt-4 space-y-4 overflow-x-auto">
          <table className="w-full min-w-[320px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400">
                <th className="pb-2 pr-2 font-medium">Name</th>
                <th className="pb-2 pr-2 font-medium">Balance</th>
                <th className="pb-2 pr-2 font-medium">APR %</th>
                <th className="pb-2 font-medium">Min pay</th>
                <th className="pb-2 w-8" />
              </tr>
            </thead>
            <tbody>
              {debts.map((d) => (
                <tr key={d.id} className="border-b border-slate-200 dark:border-zinc-800/80">
                  <td className="py-2 pr-2">
                    <input
                      className="w-full min-w-[100px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-slate-900 dark:text-white"
                      value={d.name}
                      onChange={(e) =>
                        setDebts((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, name: e.target.value } : x)),
                        )
                      }
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      className="w-full min-w-[80px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-slate-900 dark:text-white"
                      value={d.balanceStr}
                      onChange={(e) =>
                        setDebts((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, balanceStr: e.target.value } : x)),
                        )
                      }
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      step="0.01"
                      className="w-full min-w-[70px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-slate-900 dark:text-white"
                      value={d.aprStr}
                      onChange={(e) =>
                        setDebts((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, aprStr: e.target.value } : x)),
                        )
                      }
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      className="w-full min-w-[70px] rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-slate-900 dark:text-white"
                      value={d.minPaymentStr}
                      onChange={(e) =>
                        setDebts((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, minPaymentStr: e.target.value } : x)),
                        )
                      }
                    />
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      className="text-xs text-red-400 hover:text-red-300"
                      onClick={() => setDebts((prev) => prev.filter((x) => x.id !== d.id))}
                      aria-label={`Remove ${d.name}`}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() =>
            setDebts((prev) => [
              ...prev,
              {
                id: String(Date.now()),
                name: "New debt",
                balanceStr: "1000",
                aprStr: "15",
                minPaymentStr: "50",
              },
            ])
          }
          className="mt-4 rounded-lg bg-slate-200 dark:bg-zinc-800 px-4 py-2 text-sm font-medium text-slate-800 dark:text-zinc-200 hover:bg-slate-300 dark:hover:bg-zinc-700"
        >
          Add debt
        </button>

        <label className="mt-6 block">
          <span className="flex justify-between text-sm text-slate-600 dark:text-zinc-400">
            <span>Extra monthly payment</span>
            <span className="font-mono text-slate-900 dark:text-white">${debtExtra}</span>
          </span>
          <input
            type="range"
            min={0}
            max={2000}
            step={25}
            value={debtExtra}
            onChange={(e) => setDebtExtra(Number(e.target.value))}
            className="mt-2 w-full accent-blue-600"
          />
        </label>
      </div>

      <div className="min-w-0 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Avalanche vs snowball</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4">
            <h3 className="text-sm font-semibold text-blue-400">Avalanche</h3>
            <p className="mt-2 text-xs text-slate-500 dark:text-zinc-500">Highest APR first</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600 dark:text-zinc-400">Total interest</dt>
                <dd className="font-mono">{debtCompare.avalanche.paidOff ? "$"+formatMoney(debtCompare.avalanche.totalInterestPaid) : "Unpaid at 50 years"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600 dark:text-zinc-400">Payoff time</dt>
                <dd className="font-mono">
                  {!debtCompare.avalanche.paidOff
                    ? "Beyond model horizon"
                    : `${(debtCompare.avalanche.months / 12).toLocaleString(undefined, {
                        maximumFractionDigits: 1,
                      })} yrs`}
                </dd>
              </div>
            </dl>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4">
            <h3 className="text-sm font-semibold text-amber-400">Snowball</h3>
            <p className="mt-2 text-xs text-slate-500 dark:text-zinc-500">Lowest balance first</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600 dark:text-zinc-400">Total interest</dt>
                <dd className="font-mono">{debtCompare.snowball.paidOff ? "$"+formatMoney(debtCompare.snowball.totalInterestPaid) : "Unpaid at 50 years"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-600 dark:text-zinc-400">Payoff time</dt>
                <dd className="font-mono">
                  {!debtCompare.snowball.paidOff
                    ? "Beyond model horizon"
                    : `${(debtCompare.snowball.months / 12).toLocaleString(undefined, {
                        maximumFractionDigits: 1,
                      })} yrs`}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
