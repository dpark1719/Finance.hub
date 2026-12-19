"use client";
import { useEffect, useState } from "react";
import { outlook } from "@/lib/fx-outlook";

const format = (x: number) =>
  x.toLocaleString("en-US", { maximumSignificantDigits: 6 });

function Pair({ base, quote }: { base: string; quote: string }) {
  const [stats, setStats] = useState<ReturnType<typeof outlook> | undefined>();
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
      <p className="mt-2 max-w-3xl text-sm">
        About one trading month. Using five years of ECB reference rates, we
        compare projecting the historical median move with leaving the rate
        unchanged. Each historical forecast uses earlier periods only, starting
        after 20 periods. The lower average error determines the estimate. The
        range describes past moves and carries no guaranteed probability.
      </p>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Pair base="USD" quote="JPY" />
        <Pair base="USD" quote="KRW" />
        <Pair base="KRW" quote="JPY" />
      </div>
    </section>
  );
}
