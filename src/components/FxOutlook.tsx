"use client";

import { InfoDetails } from "@/components/InfoDetails";
import { useEffect, useState } from "react";
import { outlook } from "@/lib/fx-outlook";
import { transferScenario } from "@/lib/fx-transfer";

const format = (x: number) =>
  x.toLocaleString("en-US", { maximumSignificantDigits: 6 });

function Pair({ base, quote }: { base: string; quote: string }) {
  const [stats, setStats] = useState<ReturnType<typeof outlook> | undefined>();
  const [amount, setAmount] = useState(base === "KRW" ? "1000000" : "1000");
  const [fee, setFee] = useState("0");
  const [spread, setSpread] = useState("0.5");
  const scenario = stats && amount.trim() && fee.trim() && spread.trim()
    ? transferScenario(Number(amount), Number(fee), Number(spread), stats) : null;
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const r = await fetch(
          "/api/fx?from=" + base + "&to=" + quote + "&range=5y",
          { signal: controller.signal },
        );
        if (!r.ok) throw Error();
        const { history } = await r.json();
        const data = outlook(history.dates, history.rates[quote]);
        if (!controller.signal.aborted) setStats(data);
      } catch {
        if (!controller.signal.aborted) setStats(null);
      }
    };
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 3600000);
    const resume = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [base, quote]);
  return (
    <article className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-zinc-700">
      <h3 className="font-semibold">
        {base} / {quote}
      </h3>
      {stats ? (
        <>
          <p className="text-xs">
            Reference {format(stats.spot)} · {stats.date}
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {format(stats.central)} <span className="text-sm">{quote}</span>
          </p>
          <p className="text-sm">
            {stats.useMedian
              ? "Historical median change"
              : "No-change baseline"}{" "}
            · {((stats.central / stats.spot - 1) * 100).toFixed(2)}%
          </p>
          <p className="text-sm">
            Historical middle 80% applied to today’s reference
            <br />
            <strong>
              {format(stats.low)} – {format(stats.high)}
            </strong>
          </p>
          <details className="text-xs leading-5">
            <summary className="cursor-pointer">
              How did the estimates perform?
            </summary>
            {stats.tests} past forecasts · mean absolute error in return
            percentage points. Median change {stats.medianError.toFixed(2)} · No
            change {stats.flatError.toFixed(2)}. Based on {stats.n}{" "}
            non-overlapping periods.
          </details>
          <details className="rounded-lg border border-slate-200 p-3 dark:border-zinc-700 text-sm" open>
            <summary className="font-semibold cursor-pointer">What if I transfer now versus later?</summary>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="text-xs">Amount ({base})<input className="block w-full rounded border bg-transparent p-1" type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} /></label>
              <label className="text-xs">Fixed fee ({base})<input className="block w-full rounded border bg-transparent p-1" type="number" min="0" value={fee} onChange={e => setFee(e.target.value)} /></label>
              <label className="text-xs">Rate haircut (%)<input className="block w-full rounded border bg-transparent p-1" type="number" min="0" max="99" step="0.1" value={spread} onChange={e => setSpread(e.target.value)} /></label>
            </div>
            {scenario ? <div className="mt-3 space-y-1 tabular-nums">
              <p>At reference rate now: <strong>{format(scenario.now)} {quote}</strong></p>
              <p>Historical scenarios: {format(scenario.low)} – {format(scenario.high)} {quote}</p>
              <p>Central scenario: {format(scenario.central)} {quote}</p>
              <p>Difference vs now: {format(scenario.downside)} to {format(scenario.upside)} {quote}</p>
            </div> : <p className="mt-2">Enter a positive amount, smaller fee and haircut below 100%.</p>}
            <p className="mt-2 text-xs">Assumes the same fees in each case. ECB reference rates are not executable quotes; no guarantee or recommendation to delay a transfer.</p>
          </details>
        </>
      ) : (
        <p className="text-sm">
          {stats === undefined
            ? "Calculating…"
            : "Outlook unavailable. Recent, complete history is required."}
        </p>
      )}
    </article>
  );
}

export function FxOutlook() {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">
        Currency outlook · next 20 observations
      </h2>
      <InfoDetails label="How the outlook is estimated" className="mt-1 max-w-3xl"><p>
        About one trading month.<br /> Using five years of ECB reference rates, we
        compare projecting the historical median move with leaving the rate
        unchanged.<br /> Each historical forecast uses earlier periods only, starting
        after 20 periods.<br /> The lower average error determines the estimate.<br /> The
        range describes past moves and carries no guaranteed probability.
      </p></InfoDetails>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Pair base="USD" quote="JPY" />
        <Pair base="USD" quote="KRW" />
        <Pair base="KRW" quote="JPY" />
      </div>
    </section>
  );
}
