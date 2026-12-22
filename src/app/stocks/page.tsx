"use client";

import { InfoDetails } from "@/components/InfoDetails";

import { SentenceText } from "@/components/SentenceText";

import type { LetterGrade, StockReport } from "@/types/report";
import { WatchlistsPanel } from "@/components/WatchlistsPanel";
import { FearGreedWidget } from "@/components/FearGreedWidget";
import { GradeHistoryPanel } from "@/components/GradeHistoryPanel";
import { CompanyAboutCard } from "@/components/CompanyAboutCard";
import { useSupabaseUser } from "@/lib/hooks/useSupabaseUser";
import {
  KOSPI_200_INDEX_CONFIG,
  SP500_INDEX_CONFIG,
  STOCKS_INDEX_TABS,
  type StocksIndexTab,
} from "@/lib/stocks-index-config";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

const StockPriceChart = dynamic(
  () => import("@/components/StockPriceChart").then((m) => m.StockPriceChart),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-8 text-center text-sm text-slate-500 dark:text-zinc-500">
        Loading chart…
      </div>
    ),
  },
);

const IndexHeatmap = dynamic(
  () => import("@/components/Sp500Heatmap").then((m) => m.IndexHeatmap),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100/90 dark:bg-zinc-950/40 p-12 text-center text-sm text-slate-500 dark:text-zinc-500">
        Loading heatmap…
      </div>
    ),
  },
);

const IndexTopUpsidePanel = dynamic(
  () =>
    import("@/components/Sp500TopUpsidePanel").then(
      (m) => m.IndexTopUpsidePanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-950/40 p-8 text-center text-xs text-slate-500 dark:text-zinc-500">
        Loading leaders &amp; laggards…
      </div>
    ),
  },
);

const gradeStyles: Record<LetterGrade, string> = {
  A: "bg-emerald-500/15 text-emerald-900 border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300",
  B: "bg-lime-500/15 text-lime-900 border-lime-500/40 dark:bg-lime-500/20 dark:text-lime-200",
  C: "bg-amber-500/15 text-amber-900 border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200",
  D: "bg-orange-500/15 text-orange-900 border-orange-500/40 dark:bg-orange-500/20 dark:text-orange-200",
  F: "bg-red-500/15 text-red-900 border-red-500/40 dark:bg-red-500/20 dark:text-red-300",
  "—": "bg-slate-200 text-slate-600 border-slate-300 dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-600/50",
};

export default function Home() {
  const { user, ready, configured } = useSupabaseUser();
  const showWatchlistColumn = Boolean(configured && ready && user);

  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<StockReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [watchAddRequest, setWatchAddRequest] = useState(0);
  const [leadersOpen, setLeadersOpen] = useState(true);
  const [heatmapOpen, setHeatmapOpen] = useState(true);
  const [indexTab, setIndexTab] = useState<StocksIndexTab>("sp500");

  const indexConfig =
    indexTab === "sp500" ? SP500_INDEX_CONFIG : KOSPI_200_INDEX_CONFIG;

  const latestRequest = useRef(0);
  const [resolvedQuery, setResolvedQuery] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (report || err) resultRef.current?.scrollIntoView({ block: "start" });
  }, [report, err]);
  const run = useCallback(
    async (symbolOverride?: string) => {
      const symbol = (symbolOverride ?? q).trim();
      if (!symbol) return;
      const ticket = ++latestRequest.current;
      setReport(null);
      setLoading(true);
      setErr(null);
      try {
        const res = await fetch(
          `/api/report?symbol=${encodeURIComponent(symbol)}`,
        );
        const data = await res.json().catch(() => ({}));
        if (ticket !== latestRequest.current) return;
        if (!res.ok) {
          setReport(null);
          const base =
            typeof data.error === "string" ? data.error : "Request failed";
          const hint =
            typeof (data as { hint?: string }).hint === "string"
              ? (data as { hint: string }).hint
              : "";
          setErr(hint ? `${base}\n\n${hint}` : base);
          return;
        }
        setResolvedQuery(symbol);
        setReport(data as StockReport);
      } catch {
        if (ticket !== latestRequest.current) return;
        setReport(null);
        setErr("Network error");
      } finally {
        if (ticket === latestRequest.current) setLoading(false);
      }
    },
    [q],
  );

  const onHeatmapSymbol = useCallback(
    (sym: string) => {
      setQ(sym);
      void run(sym);
    },
    [run],
  );

  const onWatchlistSymbol = useCallback(
    (sym: string) => {
      setQ(sym);
      void run(sym);
    },
    [run],
  );

  const watchTicker = report && resolvedQuery === q.trim() ? report.symbol : "";
  return (
    <main className="mx-auto min-h-screen min-w-0 max-w-7xl px-4 py-6 sm:px-6">
      <header className="mb-4 border-b border-slate-200 dark:border-zinc-800 pb-4">
        <div
          className="mb-4 flex flex-wrap gap-2"
          role="tablist"
          aria-label="Index market"
        >
          {STOCKS_INDEX_TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={indexTab === id}
              onClick={() => setIndexTab(id)}
              className={`touch-manipulation rounded-lg px-4 py-2 text-sm font-medium transition ${
                indexTab === id
                  ? "bg-blue-600 text-white"
                  : "border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-500"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-center">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-widest text-slate-500 dark:text-zinc-500">
              finance.hub · Stocks
            </p>
            <h1
              className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-4xl"
              style={{ fontFamily: "var(--font-dm-sans), system-ui" }}
            >
              Stock research
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
              Search a company for fundamentals, risk and analyst targets.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void run()}
                placeholder="Company or ticker (apple, Google, AAPL, 7203.T)"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900/80 px-4 py-3 font-mono text-base text-slate-900 dark:text-white outline-none ring-blue-500/30 placeholder:text-slate-600 dark:text-zinc-600 focus:border-blue-500/50 focus:ring-2 sm:min-w-[12rem] sm:text-sm"
              />
              <button
                type="button"
                onClick={() => void run()}
                disabled={loading || !q.trim()}
                className="touch-manipulation shrink-0 rounded-lg bg-blue-600 px-5 py-3 text-base font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                {loading ? "Loading…" : "Run report"}
              </button>
              {showWatchlistColumn && (
                <button
                  type="button"
                  onClick={() => setWatchAddRequest((n) => n + 1)}
                  disabled={!watchTicker}
                  title="Adds the current ticker (search box, or last report below) to your active watchlist when signed in"
                  className="touch-manipulation shrink-0 rounded-lg border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 px-4 py-3 text-sm font-medium text-slate-800 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Watchlist +
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <FearGreedWidget />
          </div>
        </div>
      </header>

      <div className="mb-10 min-w-0 space-y-6" aria-label="Market overview">
        <section className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-[var(--card)] p-3 dark:border-zinc-800 sm:p-4" aria-label="Market heatmap">
          {!heatmapOpen && <button type="button" className="block w-full rounded-lg border border-slate-300 p-3 text-left text-sm font-medium hover:border-blue-500 dark:border-zinc-700" aria-expanded={false} onClick={() => setHeatmapOpen(true)}>Show {indexTab === "sp500" ? "S&P 500" : "KOSPI 200"} price heatmap</button>}
          {heatmapOpen && (
            <IndexHeatmap
              key={indexTab}
              apiPath={indexConfig.heatmap.apiPath}
              title={indexConfig.heatmap.title}
              description={indexConfig.heatmap.description}
              onSelectSymbol={onHeatmapSymbol}
              onCollapse={() => setHeatmapOpen(false)}
            />
          )}
        </section>
        <section className="min-w-0 space-y-3" aria-label="Analyst consensus">
            <button
              type="button"
              className="block w-full rounded-lg border border-slate-300 p-3 text-left text-sm font-medium hover:border-blue-500 dark:border-zinc-700"
              aria-expanded={leadersOpen}
              onClick={() => setLeadersOpen((open) => !open)}
            >
              {leadersOpen ? "Hide" : "Show"}{" "}
              {indexTab === "sp500" ? "S&P 500" : "KOSPI 200"} analyst target
              rankings
            </button>
            {leadersOpen && (
              <InfoDetails label="About analyst targets"><p>The first scan can take about a minute.<br /> Analyst targets can be stale or affected by stock splits.<br /> Verify large gaps at the source.</p></InfoDetails>
            )}
            {leadersOpen && (
              <IndexTopUpsidePanel
                key={indexTab}
                apiPath={indexConfig.upside.apiPath}
                ariaLabel={indexConfig.upside.ariaLabel}
                sessionKind={indexConfig.upside.sessionKind}
                onSelectSymbol={onHeatmapSymbol}
                selectedSymbol={report?.symbol ?? null}
              />
            )}
        </section>
      </div>

      <div
        className={
          showWatchlistColumn
            ? "grid gap-8 lg:grid-cols-2 lg:items-start"
            : undefined
        }
      >
        <div
          className={`min-w-0 space-y-6 ${showWatchlistColumn ? "order-2 lg:order-1" : ""}`}
        >
          <div ref={resultRef} className="scroll-mt-24" aria-live="polite">
            {loading && "Building report…"}
          </div>
          {err && (
            <div
              className="whitespace-pre-line rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
              role="alert"
            >
              {err}
            </div>
          )}

          {report && report.symbol && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/95 dark:bg-zinc-900/40 p-4 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="break-words text-xl font-semibold text-slate-900 dark:text-white sm:text-2xl">
                      {report.name ?? report.symbol}
                    </h2>
                    <p className="mt-1 break-all font-mono text-xs text-slate-600 dark:text-zinc-400 sm:text-sm">
                      {report.symbol}
                      {report.exchange ? ` · ${report.exchange}` : ""}
                      {report.currency ? ` · ${report.currency}` : ""}
                    </p>
                    {report.resolutionNote && (
                      <p className="mt-2 break-words text-sm text-blue-300/90">
                        <SentenceText text={report.resolutionNote} />
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    {report.lastPrice != null && (
                      <p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white sm:text-2xl">
                        {report.lastPrice.toLocaleString(undefined, {
                          style: "currency",
                          currency: report.currency || "USD",
                        })}
                      </p>
                    )}
                    <p className="font-mono text-xs text-slate-500 dark:text-zinc-500">
                      as of {new Date(report.asOf).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              <CompanyAboutCard
                description={report.description}
                industry={report.industry}
                website={report.website}
                fullTimeEmployees={report.fullTimeEmployees}
                recentNews={report.recentNews}
              />

              <p className="text-sm text-slate-600 dark:text-zinc-400">
                {report.peerMetrics
                  ? report.peerMetrics +
                    " peer comparisons · S&P 500 sample from " +
                    report.peerDate?.slice(0, 10)
                  : "Fixed grading thresholds · no qualifying sector sample"}
                {" · "}
                {report.metrics.filter((m) => m.value !== "—").length} of{" "}
                {report.metrics.length} values available.
              </p>
              {!report.composite && (
                <p className="rounded-lg border p-4 text-sm">
                  Insufficient evidence for a composite.<br /> We require at least six
                  eligible metrics across three pillars.<br /> See individual metrics
                  below.
                </p>
              )}
              {report.composite && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                        Composite score
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
                        {Object.values(report.composite.pillars).reduce(
                          (count, p) => count + p.metricCount,
                          0,
                        )}{" "}
                        of 13 possible inputs scored.<br /> Available pillars have
                        equal weight.<br /> Analyst targets, technical signals and
                        sentiment are excluded.<br /> A ≥85 · B ≥70 · C ≥55 · D ≥40 ·
                        F below 40.
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg border px-4 py-2 font-mono text-2xl font-semibold ${gradeStyles[report.composite.grade]}`}
                    >
                      {report.composite.grade}
                      <span className="ml-2 text-sm font-normal opacity-70">
                        {report.composite.score}
                      </span>
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(
                      Object.entries(report.composite.pillars) as [
                        string,
                        {
                          label: string;
                          score: number | null;
                          metricCount: number;
                        },
                      ][]
                    ).map(([key, p]) => (
                      <div
                        key={key}
                        className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/40 px-3 py-2"
                      >
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                          {p.label} · {p.metricCount}
                        </p>
                        <p className="mt-0.5 font-mono text-lg text-slate-800 dark:text-zinc-100">
                          {p.score == null ? "—" : Math.round(p.score)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <GradeHistoryPanel
                symbol={report.symbol}
                signedIn={showWatchlistColumn}
              />

              <StockPriceChart symbol={report.symbol} />

              {report.dataSource && report.dataSource.yahooFields > 0 && (
                <p
                  className="inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 px-3 py-1 text-xs text-slate-600 dark:text-zinc-400"
                  title="Some fields came from Yahoo Finance because Finnhub's free tier blocked or rate-limited that field (403/429)."
                >
                  {report.dataSource.totalFields -
                    report.dataSource.yahooFields}
                  /{report.dataSource.totalFields} fields from primary source
                  (Finnhub)
                </p>
              )}

              {report.warnings.length > 0 && (
                <ul className="list-outside space-y-1.5 rounded-lg border border-amber-500/25 bg-amber-500/5 py-3 pl-6 pr-4 text-sm text-amber-100/90 sm:list-inside sm:space-y-0 sm:px-4 sm:pl-4">
                  {report.warnings.map((w) => (
                    <li key={w.code + w.message}>{w.message}</li>
                  ))}
                </ul>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {report.metrics.map((m) => (
                  <article
                    key={m.id}
                    className="flex flex-col rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {m.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-zinc-500">
                          {m.subtitle}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2.5 py-1 font-mono text-sm font-medium ${gradeStyles[m.grade]}`}
                      >
                        {m.grade}
                      </span>
                    </div>
                    <p
                      className="mt-4 font-mono text-2xl font-medium tabular-nums text-slate-800 dark:text-zinc-100"
                      style={{
                        fontFamily: "var(--font-plex-mono), ui-monospace",
                      }}
                    >
                      {m.value}
                    </p>
                    <InfoDetails label="Metric explanation" className="mt-2"><p><SentenceText text={m.detail} /></p></InfoDetails>
                  </article>
                ))}
              </div>
            </div>
          )}



          <footer className="mt-16 border-t border-slate-200 dark:border-zinc-800 pt-8 text-xs text-slate-600 dark:text-zinc-600">
            <p>
              Grades are heuristic summaries for education — not a
              recommendation.<br /> Verify figures in filings.<br /> Finnhub and Yahoo
              Finance (chart + some 403 fallbacks) power prices and
              fundamentals.
            </p>
          </footer>
        </div>

        {showWatchlistColumn && (
          <aside
            className="min-w-0 order-1 lg:order-2 lg:sticky lg:top-[calc(env(safe-area-inset-top)+4.5rem)] lg:z-0 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto"
            aria-label="Watchlists"
          >
            <WatchlistsPanel
              addRequest={watchAddRequest}
              tickerToAdd={watchTicker}
              onSelectSymbol={onWatchlistSymbol}
              selectedSymbol={report?.symbol ?? null}
              className="mb-8 lg:mb-0"
            />
          </aside>
        )}
      </div>
    </main>
  );
}
