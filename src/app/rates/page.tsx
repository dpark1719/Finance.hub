"use client";

import { InfoDetails } from "@/components/InfoDetails";

import { SentenceText } from "@/components/SentenceText";

import { RateHistoryChart, type DecisionEvent, type HistoryPoint } from "@/components/RateHistoryChart";
import { useEffect, useMemo, useState } from "react";

type BondYieldSeries = {
  tenor: string;
  seriesId: string;
  current: number | null;
  history: HistoryPoint[];
};

type PolicyRate = {
  name: string;
  current: number;
  previous: number;
  lastChange: string;
  history: HistoryPoint[];
  events: DecisionEvent[];
  isLive: boolean;
  isProxy: boolean;
};

type CountryRates = {
  id: "us" | "japan" | "korea";
  country: string;
  flag: string;
  policyRate: PolicyRate;
  bondYields: BondYieldSeries[];
  bondYieldsNote: string | null;
};

type RatesResponse = { countries: CountryRates[]; live: boolean };

function ChangeBadge({ current, previous }: { current: number; previous: number }) {
  const delta = current - previous;
  if (delta === 0) {
    return <span className="text-sm font-medium text-slate-500 dark:text-zinc-500">No change vs prior</span>;
  }
  const up = delta > 0;
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${up ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
      <span aria-hidden>{up ? "↑" : "↓"}</span>
      <span>
        {up ? "Higher" : "Lower"} vs prior ({previous.toFixed(2)}%)
      </span>
    </span>
  );
}

const SUB_TABS = [
  { key: "policy", label: "Policy rate" },
  { key: "bonds", label: "Bond yields" },
] as const;
type SubTab = (typeof SUB_TABS)[number]["key"];

function CountryPanel({ country }: { country: CountryRates }) {
  const [subTab, setSubTab] = useState<SubTab>("policy");
  const { policyRate, bondYields, bondYieldsNote } = country;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Rate view">
        {SUB_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={subTab === t.key}
            onClick={() => setSubTab(t.key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              subTab === t.key
                ? "bg-blue-600 text-white"
                : "border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-500"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "policy" && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-500">
                {policyRate.name}
                {policyRate.isProxy && (
                  <span className="ml-1.5 text-xs text-amber-600 dark:text-amber-400">(interbank proxy)</span>
                )}
              </h3>
              <p
                className="mt-1 text-4xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white"
                style={{ fontFamily: "var(--font-dm-sans), system-ui" }}
              >
                {policyRate.current.toFixed(2)}
                <span className="text-2xl font-medium text-slate-600 dark:text-zinc-400">%</span>
              </p>
              <div className="mt-1">
                <ChangeBadge current={policyRate.current} previous={policyRate.previous} />
              </div>
            </div>
            <dl className="text-sm text-slate-600 dark:text-zinc-400">
              <div className="flex justify-between gap-4">
                <dt>Last change</dt>
                <dd className="text-slate-700 dark:text-zinc-300">{policyRate.lastChange}</dd>
              </div>
              <div className="mt-1 flex justify-between gap-4">
                <dt>Source</dt>
                <dd className="text-slate-700 dark:text-zinc-300">{policyRate.isLive ? "FRED · "+policyRate.history.at(-1)?.date : "Static example"}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-5">
            <RateHistoryChart
              series={[{ key: "rate", label: policyRate.name, points: policyRate.history }]}
              events={policyRate.events}
            />
            <p className="mt-2 text-[11px] text-slate-500 dark:text-zinc-500">
              Dots mark dates the rate actually changed (red = hike, green = cut) — derived from the data, not a
              hand-maintained meeting calendar. Hover the line for exact values.
            </p>
          </div>
        </div>
      )}

      {subTab === "bonds" && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
          <h3 className="text-sm font-medium text-slate-500 dark:text-zinc-500">Government bond yields</h3>
          <div className="mt-3 flex flex-wrap gap-4">
            {bondYields.map((b) => (
              <div key={b.tenor}>
                <p className="text-xs text-slate-500 dark:text-zinc-500">{b.tenor}</p>
                <p className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {b.current != null ? `${b.current.toFixed(2)}%` : "—"}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5">
            <RateHistoryChart
              series={bondYields.map((b) => ({ key: b.tenor, label: `${b.tenor} yield`, points: b.history }))}
            />
          </div>

          {bondYieldsNote && (
            <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              <SentenceText text={bondYieldsNote} />
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function RatesPage() {
  const [data, setData] = useState<RatesResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/rates");
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) {
          setErr("Could not load rates");
          return;
        }
        if (!cancelled) setData(json as RatesResponse);
      } catch {
        if (!cancelled) setErr("Network error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const countries = data?.countries ?? [];
  const us = countries.find((c) => c.id === "us");
  const japan = countries.find((c) => c.id === "japan");
  const korea = countries.find((c) => c.id === "korea");

  const spreads = useMemo(() => {
    if (!us || !japan || !korea) return null;
    return {
      usJp: us.policyRate.current - japan.policyRate.current,
      usKr: us.policyRate.current - korea.policyRate.current,
    };
  }, [us, japan, korea]);

  return (
    <main className="mx-auto min-h-screen min-w-0 max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-10 border-b border-slate-200 dark:border-zinc-800 pb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-slate-500 dark:text-zinc-500">Macro</p>
        <h1
          className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-4xl"
          style={{ fontFamily: "var(--font-dm-sans), system-ui" }}
        >
          Interest Rates
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
          Central bank rates and bond yields · {data?.live ? "FRED observations" : "source status by series"}
        </p>
      </header>

      {err && (
        <p className="mb-6 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{err}</p>
      )}

      {countries.length === 0 && !err && (
        <p className="text-sm text-slate-500 dark:text-zinc-500">Loading…</p>
      )}

      {countries.length > 0 && (
        <div className="space-y-8">
          {countries.map((c) => (
            <section key={c.id}>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                <span aria-hidden>{c.flag}</span>
                {c.country}
              </h2>
              <CountryPanel country={c} />
            </section>
          ))}
        </div>
      )}

      {spreads && (
        <section className="mt-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-6">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Rate differential</h2>
          <InfoDetails label="Why rate differences matter" className="mt-1"><p>
            The gap between U.S. policy rates and those in Japan and Korea matters for{" "}
            <span className="text-slate-700 dark:text-zinc-300">carry trades</span>: investors borrow in low-rate
            currencies (often JPY) and invest in higher-yielding assets elsewhere.<br /> Wider spreads can attract such
            flows; narrowing spreads or FX volatility can unwind positions quickly.
          </p></InfoDetails>
          <ul className="mt-6 space-y-4">
            <li className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 dark:border-zinc-800/80 pb-4">
              <span className="text-slate-600 dark:text-zinc-400">U.S. vs Japan (Fed − BOJ)</span>
              <span
                className={`text-2xl font-semibold tabular-nums ${spreads.usJp >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-400"}`}
              >
                {spreads.usJp >= 0 ? "+" : ""}
                {spreads.usJp.toFixed(2)} pp
              </span>
            </li>
            <li className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-slate-600 dark:text-zinc-400">U.S. vs Korea (Fed − BOK)</span>
              <span
                className={`text-2xl font-semibold tabular-nums ${spreads.usKr >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-400"}`}
              >
                {spreads.usKr >= 0 ? "+" : ""}
                {spreads.usKr.toFixed(2)} pp
              </span>
            </li>
          </ul>
        </section>
      )}
    </main>
  );
}
