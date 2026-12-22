"use client";

import { WiseRates } from "@/components/WiseRates";
import { FxMethods } from "@/components/FxMethods";
import { FxOutlook } from "@/components/FxOutlook";
import { useSupabaseUser } from "@/lib/hooks/useSupabaseUser";
import { debounce } from "@/lib/debounce";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type FxHistory = {
  dates: string[];
  rates: Record<string, number[]>;
};

type FxResponse = {
  base: string;
  date: string;
  rates: Record<string, number>;
  converted?: Record<string, number>;
  history: FxHistory;
};

const CURRENCIES = ["USD", "JPY", "KRW", "EUR"] as const;

type FxRange = "1m" | "3m" | "6m" | "1y" | "5y" | "max";

const RANGE_BUTTONS: { value: FxRange; label: string }[] = [
  { value: "1m", label: "1M" },
  { value: "3m", label: "3M" },
  { value: "6m", label: "6M" },
  { value: "1y", label: "1Y" },
  { value: "5y", label: "5Y" },
  { value: "max", label: "Max" },
];

function InteractiveChart({
  values,
  dates,
  className,
}: {
  values: number[];
  dates: string[];
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{
    x: number;
    y: number;
    value: number;
    date: string;
    clientX: number;
  } | null>(null);

  const clean: { value: number; date: string; index: number }[] = [];
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i])) {
      clean.push({ value: values[i], date: dates[i] ?? "", index: i });
    }
  }

  if (clean.length < 2) {
    return (
      <div
        className={`flex h-40 items-center justify-center text-xs text-slate-500 dark:text-zinc-500 ${className ?? ""}`}
      >
        No chart data
      </div>
    );
  }

  const rawValues = clean.map((c) => c.value);
  const min = Math.min(...rawValues);
  const max = Math.max(...rawValues);
  const pad = max === min ? 1 : (max - min) * 0.1;
  const y0 = min - pad;
  const y1 = max + pad;
  const W = 600;
  const H = 160;
  const PL = 0;
  const PR = 0;
  const PT = 8;
  const PB = 8;
  const innerW = W - PL - PR;
  const innerH = H - PT - PB;

  const sx = (i: number) => PL + (i / (clean.length - 1)) * innerW;
  const sy = (v: number) => PT + innerH - ((v - y0) / (y1 - y0)) * innerH;

  const points = clean.map((c, i) => `${sx(i).toFixed(1)},${sy(c.value).toFixed(1)}`).join(" ");

  const areaPath = `M ${sx(0).toFixed(1)},${(PT + innerH).toFixed(1)} L ${clean.map((c, i) => `${sx(i).toFixed(1)},${sy(c.value).toFixed(1)}`).join(" L ")} L ${sx(clean.length - 1).toFixed(1)},${(PT + innerH).toFixed(1)} Z`;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.round(((mouseX - PL) / innerW) * (clean.length - 1));
    const clamped = Math.max(0, Math.min(clean.length - 1, idx));
    const pt = clean[clamped];
    setHover({
      x: sx(clamped),
      y: sy(pt.value),
      value: pt.value,
      date: pt.date,
      clientX: e.clientX,
    });
  };

  const handleMouseLeave = () => setHover(null);

  const first = clean[0].value;
  const last = clean[clean.length - 1].value;
  const isUp = last >= first;

  return (
    <div ref={containerRef} className={`relative w-full ${className ?? ""}`}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-40 w-full"
        preserveAspectRatio="none"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ cursor: "crosshair" }}
      >
        <defs>
          <linearGradient id="fxChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isUp ? "rgb(34 197 94)" : "rgb(239 68 68)"} stopOpacity="0.25" />
            <stop offset="100%" stopColor={isUp ? "rgb(34 197 94)" : "rgb(239 68 68)"} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#fxChartGrad)" />
        <polyline
          fill="none"
          stroke={isUp ? "rgb(34 197 94)" : "rgb(239 68 68)"}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points}
        />
        {hover && (
          <>
            <line
              x1={hover.x}
              y1={PT}
              x2={hover.x}
              y2={PT + innerH}
              stroke="rgb(161 161 170)"
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <circle cx={hover.x} cy={hover.y} r="4" fill="white" stroke={isUp ? "rgb(34 197 94)" : "rgb(239 68 68)"} strokeWidth="2" />
          </>
        )}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute left-0 top-0 z-10 -translate-y-full px-1 pb-1" style={{ left: `${(hover.x / W) * 100}%`, top: `${(hover.y / H) * 100}%`, transform: "translate(-50%, -110%)" }}>
          <div className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs shadow-lg">
            <p className="font-mono font-medium text-slate-900 dark:text-white">{hover.value.toLocaleString(undefined, { maximumFractionDigits: 6 })}</p>
            <p className="text-slate-600 dark:text-zinc-400">{hover.date}</p>
          </div>
        </div>
      )}
      <div className="mt-1 flex justify-between text-[10px] text-slate-500 dark:text-zinc-500">
        <span>{clean[0].date}</span>
        <span>{clean[clean.length - 1].date}</span>
      </div>
    </div>
  );
}

async function fetchFx(
  from: string,
  to: string,
  amount?: number,
  range?: FxRange,
): Promise<FxResponse> {
  const params = new URLSearchParams();
  params.set("from", from);
  params.set("to", to);
  if (amount !== undefined) {
    params.set("amount", String(amount));
  }
  if (range !== undefined) {
    params.set("range", range);
  }
  const res = await fetch(`/api/fx?${params.toString()}`);
  const data = (await res.json()) as FxResponse & { error?: string };
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Request failed");
  }
  return data as FxResponse;
}

function fetchPairHistory(from: string, to: string, range: FxRange): Promise<FxResponse> {
  return fetchFx(from, to, undefined, range);
}

export default function FxPage() {
  const [amountStr, setAmountStr] = useState("1");
  const amount = Number(amountStr);
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("JPY");
  const [result, setResult] = useState<FxResponse | null>(null);
  const [convertLoading, setConvertLoading] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  const [usdJpy, setUsdJpy] = useState<FxResponse | null>(null);
  const [usdKrw, setUsdKrw] = useState<FxResponse | null>(null);
  const [krwJpy, setKrwJpy] = useState<FxResponse | null>(null);
  const [gridLoading, setGridLoading] = useState(true);
  const [gridError, setGridError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const [rangeUsdJpy, setRangeUsdJpy] = useState<FxRange>("1m");
  const [rangeUsdKrw, setRangeUsdKrw] = useState<FxRange>("1m");
  const [rangeKrwJpy, setRangeKrwJpy] = useState<FxRange>("1m");
  const [historyLoadingUsdJpy, setHistoryLoadingUsdJpy] = useState(false);
  const [historyLoadingUsdKrw, setHistoryLoadingUsdKrw] = useState(false);
  const [historyLoadingKrwJpy, setHistoryLoadingKrwJpy] = useState(false);

  const { user, ready, configured } = useSupabaseUser();
  const [favoritePairs, setFavoritePairs] = useState<{ from: string; to: string }[]>([]);
  const prefsHydrating = useRef(true);

  const saveFxPrefs = useMemo(
    () =>
      debounce((payload: Record<string, unknown>) => {
        void fetch("/api/me/fx", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        }).catch(() => {});
      }, 700),
    [],
  );

  useEffect(() => {
    if (!ready || !user || !configured) {
      prefsHydrating.current = true;
      return;
    }
    let cancelled = false;
    prefsHydrating.current = true;
    void fetch("/api/me/fx")
      .then((r) => r.json())
      .then((d: { payload?: Record<string, unknown> }) => {
        if (cancelled) return;
        const p = d.payload ?? {};
        if (typeof p.amountStr === "string") setAmountStr(p.amountStr);
        const pf = p.from;
        const pt = p.to;
        if (typeof pf === "string" && (CURRENCIES as readonly string[]).includes(pf)) setFrom(pf);
        if (typeof pt === "string" && (CURRENCIES as readonly string[]).includes(pt)) setTo(pt);
        if (typeof p.rangeUsdJpy === "string") setRangeUsdJpy(p.rangeUsdJpy as FxRange);
        if (typeof p.rangeUsdKrw === "string") setRangeUsdKrw(p.rangeUsdKrw as FxRange);
        if (typeof p.rangeKrwJpy === "string") setRangeKrwJpy(p.rangeKrwJpy as FxRange);
        if (Array.isArray(p.favoritePairs)) {
          const pairs: { from: string; to: string }[] = [];
          for (const x of p.favoritePairs) {
            if (!x || typeof x !== "object") continue;
            const o = x as { from?: string; to?: string };
            if (
              typeof o.from === "string" &&
              typeof o.to === "string" &&
              (CURRENCIES as readonly string[]).includes(o.from) &&
              (CURRENCIES as readonly string[]).includes(o.to) &&
              o.from !== o.to
            ) {
              pairs.push({ from: o.from, to: o.to });
            }
          }
          setFavoritePairs(pairs);
        }
        requestAnimationFrame(() => {
          prefsHydrating.current = false;
        });
      })
      .catch(() => {
        prefsHydrating.current = false;
      });
    return () => {
      cancelled = true;
    };
  }, [ready, user, configured]);

  useEffect(() => {
    if (!ready || !user || !configured) return;
    if (prefsHydrating.current) return;
    saveFxPrefs({
      amountStr,
      from,
      to,
      rangeUsdJpy,
      rangeUsdKrw,
      rangeKrwJpy,
      favoritePairs,
    });
  }, [
    amountStr,
    from,
    to,
    rangeUsdJpy,
    rangeUsdKrw,
    rangeKrwJpy,
    favoritePairs,
    ready,
    user,
    configured,
    saveFxPrefs,
  ]);

  const addFavoritePair = useCallback(() => {
    if (from === to) return;
    setFavoritePairs((prev) => {
      const key = `${from}/${to}`;
      if (prev.some((p) => `${p.from}/${p.to}` === key)) return prev;
      return [...prev, { from, to }];
    });
  }, [from, to]);

  const applyFavorite = useCallback((f: { from: string; to: string }) => {
    setFrom(f.from);
    setTo(f.to);
  }, []);

  const removeFavorite = useCallback((f: { from: string; to: string }) => {
    setFavoritePairs((prev) => prev.filter((p) => !(p.from === f.from && p.to === f.to)));
  }, []);

  const loadGrid = useCallback(async () => {
    setGridLoading(true);
    setGridError(null);
    try {
      const [usdMulti, krwJpyData] = await Promise.all([
        fetchFx("USD", "JPY,KRW,EUR", undefined, "1m"),
        fetchFx("KRW", "JPY", undefined, "1m"),
      ]);

      const jpy = usdMulti.rates.JPY;
      const krw = usdMulti.rates.KRW;
      setUsdJpy({
        ...usdMulti,
        rates: typeof jpy === "number" ? { JPY: jpy } : {},
        history: {
          dates: usdMulti.history.dates,
          rates: { JPY: usdMulti.history.rates.JPY ?? [] },
        },
      });
      setUsdKrw({
        ...usdMulti,
        rates: typeof krw === "number" ? { KRW: krw } : {},
        history: {
          dates: usdMulti.history.dates,
          rates: { KRW: usdMulti.history.rates.KRW ?? [] },
        },
      });
      setKrwJpy(krwJpyData);
      setUpdatedAt(Date.now());
    } catch (e) {
      setGridError(e instanceof Error ? e.message : "Failed to load rates");
    } finally {
      setGridLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGrid();
  }, [loadGrid]);

  const handleRangeUsdJpy = useCallback(async (r: FxRange) => {
    setRangeUsdJpy(r);
    setHistoryLoadingUsdJpy(true);
    try {
      const data = await fetchPairHistory("USD", "JPY", r);
      const jpy = data.rates.JPY;
      setUsdJpy({
        ...data,
        rates: typeof jpy === "number" ? { JPY: jpy } : {},
        history: { dates: data.history.dates, rates: { JPY: data.history.rates.JPY ?? [] } },
      });
      setUpdatedAt(Date.now());
    } catch (e) {
      setGridError(e instanceof Error ? e.message : "Failed to load chart");
    } finally {
      setHistoryLoadingUsdJpy(false);
    }
  }, []);

  const handleRangeUsdKrw = useCallback(async (r: FxRange) => {
    setRangeUsdKrw(r);
    setHistoryLoadingUsdKrw(true);
    try {
      const data = await fetchPairHistory("USD", "KRW", r);
      const krw = data.rates.KRW;
      setUsdKrw({
        ...data,
        rates: typeof krw === "number" ? { KRW: krw } : {},
        history: { dates: data.history.dates, rates: { KRW: data.history.rates.KRW ?? [] } },
      });
      setUpdatedAt(Date.now());
    } catch (e) {
      setGridError(e instanceof Error ? e.message : "Failed to load chart");
    } finally {
      setHistoryLoadingUsdKrw(false);
    }
  }, []);

  const handleRangeKrwJpy = useCallback(async (r: FxRange) => {
    setRangeKrwJpy(r);
    setHistoryLoadingKrwJpy(true);
    try {
      const data = await fetchPairHistory("KRW", "JPY", r);
      setKrwJpy(data);
      setUpdatedAt(Date.now());
    } catch (e) {
      setGridError(e instanceof Error ? e.message : "Failed to load chart");
    } finally {
      setHistoryLoadingKrwJpy(false);
    }
  }, []);

  const handleConvert = async () => {
    if (!amountStr.trim() || !Number.isFinite(amount) || amount <= 0) { setResult(null); setConvertError("Enter a positive amount."); return; }
    if (from === to) {
      setConvertError("Choose two different currencies.");
      setResult(null);
      return;
    }
    setConvertLoading(true);
    setConvertError(null);
    try {
      const data = await fetchFx(from, to, amount);
      setResult(data);
    } catch (e) {
      setResult(null);
      setConvertError(e instanceof Error ? e.message : "Conversion failed");
    } finally {
      setConvertLoading(false);
    }
  };

  const displayConverted = useMemo(() => {
    if (!result || result.base !== from || !amountStr.trim() || amount <= 0) return null;
    const v = result.rates[to] * amount;
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  }, [result, to, from, amount, amountStr]);

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const formatTs = (ts: number | null) => {
    if (ts === null) return "—";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
  };

  const rateCard = (
    label: string,
    data: FxResponse | null,
    baseCode: string,
    quoteCode: string,
    range: FxRange,
    onRangeChange: (r: FxRange) => void | Promise<void>,
    historyLoading: boolean,
  ) => {
    const direct =
      data?.rates[quoteCode] != null && Number.isFinite(data.rates[quoteCode])
        ? data.rates[quoteCode]
        : null;
    const inverse = direct !== null && direct !== 0 ? 1 / direct : null;
    const series = data?.history?.rates?.[quoteCode] ?? [];
    const historyDates = data?.history?.dates ?? [];

    return (
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/95 dark:bg-zinc-900/40 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">{label}</p>
        {gridLoading && !data ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-zinc-500">Loading…</p>
        ) : direct === null ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-zinc-500">No data available</p>
        ) : (
          <>
            <p className="mt-2 font-mono text-lg text-slate-900 dark:text-white">
              1 {baseCode} = {direct.toLocaleString(undefined, { maximumFractionDigits: 4 })} {quoteCode}
            </p>
            <p className="mt-1 font-mono text-sm text-slate-600 dark:text-zinc-400">
              1 {quoteCode} = {inverse !== null ? inverse.toLocaleString(undefined, { maximumFractionDigits: 8 }) : "—"} {baseCode}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-zinc-500">Rate date {data?.date} · Retrieved {formatTs(updatedAt)}</p>
            <div className="mt-3 border-t border-slate-200 dark:border-zinc-800/80 pt-3">
              <div className="mb-2 flex flex-wrap gap-1">
                {RANGE_BUTTONS.map(({ value, label: btnLabel }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => void onRangeChange(value)}
                    disabled={historyLoading || gridLoading}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition disabled:opacity-50 ${
                      range === value
                        ? "bg-blue-600 text-white"
                        : "bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-300 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {btnLabel}
                  </button>
                ))}
              </div>
              <div className={historyLoading ? "opacity-50 transition-opacity" : ""}>
                <InteractiveChart values={series} dates={historyDates} />
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <main className="mx-auto min-h-screen min-w-0 max-w-5xl px-4 py-10 sm:px-6">
      <header className="mb-10 border-b border-slate-200 dark:border-zinc-800 pb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-slate-500 dark:text-zinc-500">Travel money</p>
        <h1
          className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-4xl"
          style={{ fontFamily: "var(--font-dm-sans), system-ui" }}
        >
          Currency Exchange
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
          Daily reference rates from the European Central Bank via Frankfurter. Compare pairs and
          hover over charts to see exact rates on any date.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/60 p-4 sm:p-6">
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Amount</label>
            <input
              type="number"
              min={0}
              step="any"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="mt-1 w-full max-w-xs rounded-lg border border-slate-300 dark:border-zinc-700 bg-[var(--card)] px-3 py-2 text-slate-900 dark:text-white outline-none ring-blue-500/0 transition focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">From</label>
              <select
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-[var(--card)] px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-center sm:pb-0.5">
              <button
                type="button"
                onClick={swap}
                className="rounded-lg border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800/80 px-4 py-2 text-sm font-medium text-slate-800 dark:text-zinc-200 transition hover:bg-slate-200 dark:hover:bg-zinc-700"
                aria-label="Swap currencies"
              >
                ⇄ Swap
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">To</label>
              <select
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-[var(--card)] px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500/60 focus:ring-2 focus:ring-blue-500/30"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => void handleConvert()}
            disabled={convertLoading}
            className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-slate-900 dark:text-white shadow-sm transition hover:bg-blue-500 disabled:opacity-60"
          >
            {convertLoading ? "Converting…" : "Convert"}
          </button>
          {convertError && <p className="text-sm text-red-400">{convertError}</p>}
        </div>

        {displayConverted !== null && (
          <div className="mt-8 rounded-xl border border-slate-200 dark:border-zinc-800/80 bg-black/20 p-6">
            <p className="text-sm text-slate-500 dark:text-zinc-500">Estimated conversion before fees</p>
            <p className="mt-1 break-words text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              {displayConverted.toLocaleString(undefined, { maximumFractionDigits: 4 })}{" "}
              <span className="text-xl font-medium text-slate-600 dark:text-zinc-400 sm:text-2xl">{to}</span>
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-zinc-500">
              Rate date: {result?.date ?? "—"} · Base {result?.base ?? "—"}
            </p>
          </div>
        )}

        {user && configured && (
          <div className="mt-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/40 p-4">
            <p className="text-xs font-medium text-slate-600 dark:text-zinc-400">Saved to your account</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
              Converter settings and chart ranges sync automatically when signed in.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addFavoritePair}
                disabled={from === to}
                className="rounded-lg border border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40"
              >
                Save {from}/{to} to favorites
              </button>
            </div>
            {favoritePairs.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {favoritePairs.map((f) => (
                  <li
                    key={`${f.from}-${f.to}`}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 px-2 py-1 font-mono text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => applyFavorite(f)}
                      className="text-slate-800 dark:text-zinc-200 hover:underline"
                    >
                      {f.from}/{f.to}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFavorite(f)}
                      className="text-slate-500 hover:text-red-400"
                      aria-label="Remove favorite"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <WiseRates from={from} to={to} amount={amount} />
      <FxMethods key={`${from}:${to}:${amountStr}`} from={from} to={to} amount={amount} reference={result?.base === from && result.rates[to] ? {rate:result.rates[to],date:result.date} : null} />

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Popular pairs</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-500">
          Hover over charts to see exact rates. Select a time range below each chart.
        </p>
        {gridError && <p className="mt-4 text-sm text-red-400">{gridError}</p>}
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {rateCard("USD / JPY", usdJpy, "USD", "JPY", rangeUsdJpy, handleRangeUsdJpy, historyLoadingUsdJpy)}
          {rateCard("USD / KRW", usdKrw, "USD", "KRW", rangeUsdKrw, handleRangeUsdKrw, historyLoadingUsdKrw)}
          {rateCard("KRW / JPY", krwJpy, "KRW", "JPY", rangeKrwJpy, handleRangeKrwJpy, historyLoadingKrwJpy)}
        </div>
      </section>

      <FxOutlook />
    </main>
  );
}
