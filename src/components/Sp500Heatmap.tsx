"use client";

import { InfoDetails } from "@/components/InfoDetails";
import { SentenceText } from "@/components/SentenceText";

import { DailyMovers } from "@/components/DailyMovers";
import type { HeatmapRangeKey } from "@/lib/yahoo-chart-presets";
import { HEATMAP_RANGE_OPTIONS } from "@/lib/yahoo-chart-presets";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer,
  Tooltip,
  Treemap,
  type TooltipProps,
} from "recharts";

type Leaf = {
  name: string;
  companyName?: string;
  size: number;
  changePct: number | null;
  o: number | null;
  h: number | null;
  l: number | null;
  c: number | null;
  searchSymbol: string;
  isLeaf: true;
};

type Branch = { name: string; children: (Branch | Leaf)[] };

const MAX_TREEMAP_LEAF_SIZE = 6e14;
const TOP_MOVERS_PER_SIDE = 5;

function flattenLeaves(nodes: (Branch | Leaf)[]): Leaf[] {
  const out: Leaf[] = [];
  for (const n of nodes) {
    if ("isLeaf" in n && n.isLeaf) {
      out.push(n);
    } else {
      out.push(...flattenLeaves((n as Branch).children));
    }
  }
  return out;
}

/** Top N gainers and top N decliners for the selected period, keyed by ticker so the
 * treemap can ring them regardless of tile size (which is driven by cap × |move|, not rank). */
function computeTopMovers(
  tree: Branch[],
  perSide: number,
): Map<string, { rank: number; direction: "up" | "down" }> {
  const leaves = flattenLeaves(tree).filter(
    (l) => l.changePct != null && Number.isFinite(l.changePct),
  );
  const gainers = [...leaves].sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0)).slice(0, perSide);
  const decliners = [...leaves].sort((a, b) => (a.changePct ?? 0) - (b.changePct ?? 0)).slice(0, perSide);
  const map = new Map<string, { rank: number; direction: "up" | "down" }>();
  gainers.forEach((l, i) => map.set(l.searchSymbol, { rank: i + 1, direction: "up" }));
  decliners.forEach((l, i) => {
    if (!map.has(l.searchSymbol)) map.set(l.searchSymbol, { rank: i + 1, direction: "down" });
  });
  return map;
}

/** Clamp bad Yahoo caps before Recharts squarify (KOSPI `.KS` can mis-report marketCap). */
function sanitizeHeatmapTree(nodes: Branch[]): Branch[] {
  function walk(n: Branch | Leaf): Branch | Leaf {
    if ("isLeaf" in n && n.isLeaf) {
      const size = Number.isFinite(n.size) ? Math.min(Math.max(n.size, 50_000), MAX_TREEMAP_LEAF_SIZE) : 50_000;
      return { ...n, size };
    }
    const branch = n as Branch;
    return { ...branch, children: branch.children.map((c) => walk(c as Branch | Leaf)) as (Branch | Leaf)[] };
  }
  return nodes.map((b) => walk(b) as Branch);
}

type Payload = {
  name?: string;
  companyName?: string;
  size?: number;
  children?: unknown[];
  isLeaf?: boolean;
  changePct?: number | null;
  o?: number | null;
  h?: number | null;
  l?: number | null;
  c?: number | null;
  searchSymbol?: string;
};

function leafFill(changePct: number | null): string {
  if (changePct == null || !Number.isFinite(changePct)) return "#3f3f46";
  const t = Math.max(-6, Math.min(6, changePct)) / 6;
  if (t <= 0) {
    const k = 1 + t;
    const r = Math.round(220 - 40 * k);
    const g = Math.round(38 + 20 * k);
    const b = Math.round(38 + 25 * k);
    return `rgb(${r},${g},${b})`;
  }
  const k = t;
  const r = Math.round(20 + 30 * (1 - k));
  const g = Math.round(140 + 80 * k);
  const b = Math.round(60 + 40 * k);
  return `rgb(${r},${g},${b})`;
}

function fmtPx(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function HeatTooltip({
  active,
  payload,
  periodLabel = "1 day",
}: TooltipProps<number, string> & { periodLabel?: string }) {
  if (!active || !payload?.length) return null;
  const raw = payload[0]?.payload as Payload | undefined;
  const isStockTile = Boolean(raw?.searchSymbol);
  if (!isStockTile) {
    return (
      <div className="max-w-xs rounded-lg border border-slate-300 dark:border-zinc-600 bg-slate-50 dark:bg-zinc-950/95 px-3 py-2 text-xs text-slate-800 dark:text-zinc-200 shadow-xl backdrop-blur-sm">
        <p className="font-semibold uppercase tracking-wide text-slate-600 dark:text-zinc-400">{raw?.name}</p>
        <p className="mt-1 text-slate-500 dark:text-zinc-500">Sector / industry group</p>
      </div>
    );
  }
  if (!raw) return null;
  const ch = raw.changePct;
  const chStr =
    ch == null || !Number.isFinite(ch) ? "—" : `${ch >= 0 ? "+" : ""}${ch.toFixed(2)}%`;
  const company = typeof raw.companyName === "string" ? raw.companyName.trim() : "";
  const sym = raw.searchSymbol ?? "";
  const title = company || sym;
  return (
    <div className="max-w-sm rounded-lg border border-slate-300 dark:border-zinc-600 bg-slate-50 dark:bg-zinc-950/95 px-3 py-2.5 text-xs text-slate-800 dark:text-zinc-100 shadow-xl backdrop-blur-sm">
      <p className="text-sm font-semibold leading-snug text-slate-900 dark:text-white">{title}</p>
      {company ? (
        <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-zinc-500">{sym}</p>
      ) : null}
      <p className="mt-1.5 tabular-nums text-slate-700 dark:text-zinc-300">
        <span className="text-slate-500 dark:text-zinc-500">O</span> {fmtPx(raw.o ?? null)}
        {" · "}
        <span className="text-slate-500 dark:text-zinc-500">H</span> {fmtPx(raw.h ?? null)}
        {" · "}
        <span className="text-slate-500 dark:text-zinc-500">L</span> {fmtPx(raw.l ?? null)}
        {" · "}
        <span className="text-slate-500 dark:text-zinc-500">C</span> {fmtPx(raw.c ?? null)}
      </p>
      <p className="mt-1.5 font-mono tabular-nums text-slate-800 dark:text-zinc-200">
        {periodLabel} {chStr}
      </p>
    </div>
  );
}

/** Recharts passes one flat object (layout + your data fields) — not `payload`. */
type TreemapCellProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Recharts may omit this on synthetic nodes */
  name?: string;
  /** Present on branch nodes after squarify; absent or empty on leaves */
  children?: unknown[];
  changePct?: number | null;
  o?: number | null;
  h?: number | null;
  l?: number | null;
  c?: number | null;
  searchSymbol?: string;
  isLeaf?: boolean;
  onLeafClick?: (symbol: string) => void;
  topRank?: number;
  topDirection?: "up" | "down";
};

function HeatmapCell({
  x,
  y,
  width,
  height,
  name,
  children,
  changePct,
  searchSymbol,
  isLeaf: isLeafFlag,
  onLeafClick,
  topRank,
  topDirection,
}: TreemapCellProps) {
  if (width < 2 || height < 2) return null;
  const isLeaf = isLeafFlag === true || !children?.length;
  const branchLabel = String(name ?? "").trim();

  if (!isLeaf) {
    const fs = Math.min(13, Math.max(9, height * 0.12));
    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          className="fill-slate-200 stroke-slate-300 dark:fill-[#0c0c0e] dark:stroke-zinc-800"
          strokeWidth={1}
        />
        {width > 50 && height > fs + 6 && branchLabel && (
          <text
            x={x + 6}
            y={y + fs + 2}
            className="fill-slate-600 dark:fill-[#a1a1aa]"
            fontSize={fs}
            fontWeight={600}
            style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}
          >
            {branchLabel.length > 28 ? `${branchLabel.slice(0, 26)}…` : branchLabel}
          </text>
        )}
      </g>
    );
  }

  const cp = changePct ?? null;
  const fill = leafFill(cp);
  const showTxt = width > 34 && height > 26;
  const pctStr =
    cp == null || !Number.isFinite(cp) ? "—" : `${cp >= 0 ? "+" : ""}${cp.toFixed(2)}%`;
  const fs = Math.min(11, width / 4);
  const fs2 = Math.min(9, width / 5);
  const sym = searchSymbol;
  const leafLabel = (String(name ?? "").trim() || sym || "—").trim();
  const ringColor = topDirection === "up" ? "#facc15" : topDirection === "down" ? "#22d3ee" : null;

  return (
    <g
      role="button"
      tabIndex={0}
      className="outline-none"
      style={{ cursor: "pointer" }}
      onClick={() => sym && onLeafClick?.(sym)}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && sym) {
          e.preventDefault();
          onLeafClick?.(sym);
        }
      }}
    >
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={fill}
        stroke="#09090b"
        strokeWidth={0.5}
      />
      {ringColor && (
        <>
          {/* Black halo first so the color reads against both red and green fills. */}
          <rect
            x={x + 1}
            y={y + 1}
            width={Math.max(width - 2, 0)}
            height={Math.max(height - 2, 0)}
            fill="none"
            stroke="#000000"
            strokeWidth={4}
          />
          <rect
            x={x + 1}
            y={y + 1}
            width={Math.max(width - 2, 0)}
            height={Math.max(height - 2, 0)}
            fill="none"
            stroke={ringColor}
            strokeWidth={2}
          />
        </>
      )}
      {ringColor && width > 18 && height > 16 && (
        <>
          <rect
            x={x + 3}
            y={y + 3}
            width={Math.min(20, width - 6)}
            height={12}
            rx={2}
            fill="#000000"
            fillOpacity={0.85}
          />
          <text
            x={x + 5}
            y={y + 12}
            fill={ringColor}
            fontSize={Math.min(10, width / 4)}
            fontWeight={800}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            #{topRank}
          </text>
        </>
      )}
      {showTxt && (
        <>
          <text
            x={x + width / 2}
            y={y + height / 2 - (height > 40 ? 5 : 0)}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#fafafa"
            fontSize={fs}
            fontWeight={600}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {leafLabel.length > 8 ? `${leafLabel.slice(0, 7)}…` : leafLabel}
          </text>
          {height > 36 && (
            <text
              x={x + width / 2}
              y={y + height / 2 + 12}
              textAnchor="middle"
              fill="#f4f4f5"
              fontSize={fs2}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {pctStr}
            </text>
          )}
        </>
      )}
    </g>
  );
}

export function IndexHeatmap({
  onSelectSymbol,
  apiPath,
  title,
  description,
  onCollapse,
}: {
  onSelectSymbol: (finnhubSymbol: string) => void;
  apiPath: string;
  title: string;
  description: string;
  onCollapse?: () => void;
}) {
  const [heatmapRange, setHeatmapRange] = useState<HeatmapRangeKey>("1d");
  const [periodLabel, setPeriodLabel] = useState("1 day");
  const [tree, setTree] = useState<Branch[]>([]);
  const [dailyTree,setDailyTree]=useState<Branch[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [refreshAfter, setRefreshAfter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Bumps after each successful load so Recharts Treemap remounts with new `changePct` values. */
  const [treemapEpoch, setTreemapEpoch] = useState(0);
  /** Ignore late responses when the user switches period before the prior fetch finishes. */
  const loadSeq = useRef(0);

  const load = useCallback(async (range: HeatmapRangeKey, clearTreeForNewPeriod: boolean) => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    if (clearTreeForNewPeriod) setTree([]);
    try {
      const res = await fetch(
        `${apiPath}?range=${encodeURIComponent(range)}`,
        { cache: "no-store" },
      );
      const data = await res.json().catch(() => ({}));
      if (seq !== loadSeq.current) return;
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not load heatmap");
        setTree([]);
        return;
      }
      const bodyRange = data.range;
      if (bodyRange !== range) {
        setError("Heatmap response did not match the selected period. Try again.");
        setTree([]);
        return;
      }
      const nextTree = sanitizeHeatmapTree(
        Array.isArray(data.tree) ? (data.tree as Branch[]) : [],
      );
      setTree(nextTree);
      if(range==="1d")setDailyTree(nextTree);
      setGeneratedAt(typeof data.generatedAt === "string" ? data.generatedAt : null);
      setRefreshAfter(typeof data.refreshAfter === "string" ? data.refreshAfter : null);
      setPeriodLabel(typeof data.periodLabel === "string" ? data.periodLabel : "1 day");
      if (nextTree.length > 0) setTreemapEpoch((e) => e + 1);
    } catch {
      if (seq !== loadSeq.current) return;
      setError("Network error");
      setTree([]);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [apiPath]);

  useEffect(() => {
    void load(heatmapRange, true);
  }, [load, heatmapRange]);

  useEffect(() => {
    const id = window.setInterval(() => void load(heatmapRange, false), 3600_000);
    return () => window.clearInterval(id);
  }, [load, heatmapRange]);

  useEffect(()=>{if(heatmapRange==="1d")return;let active=true;const refresh=async()=>{try{const r=await fetch(apiPath+"?range=1d",{cache:"no-store"});const d=await r.json();if(active&&r.ok&&d.range==="1d"&&Array.isArray(d.tree))setDailyTree(d.tree);}catch{/* keep latest daily snapshot until expired */}};void refresh();const timer=setInterval(refresh,3600000);return()=>{active=false;clearInterval(timer)}},[apiPath,heatmapRange]);

  const topMovers = useMemo(() => computeTopMovers(tree, TOP_MOVERS_PER_SIDE), [tree]);

  const treemapCellContent = useCallback(
    (props: unknown) => {
      const p = props as TreemapCellProps;
      const info = p.searchSymbol ? topMovers.get(p.searchSymbol) : undefined;
      return (
        <HeatmapCell
          {...p}
          topRank={info?.rank}
          topDirection={info?.direction}
          onLeafClick={(sym) => {
            onSelectSymbol(sym);
          }}
        />
      );
    },
    [onSelectSymbol, topMovers],
  );

  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">Color shows return; tile size reflects market cap and move size. Click a ticker to open its report.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {generatedAt && <span className="font-mono text-slate-600 dark:text-zinc-400">Updated {new Date(generatedAt).toLocaleString()}{refreshAfter && ` · Next ~ ${new Date(refreshAfter).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}</span>}
          {onCollapse && <button type="button" aria-expanded={true} aria-label={`Hide ${title}`} onClick={onCollapse} className="rounded-lg border px-2.5 py-1.5 font-medium hover:border-blue-500 dark:border-zinc-700">Hide</button>}
        </div>
      </div>
      <InfoDetails label="How to read the heatmap" className="mb-3"><p><SentenceText text={description}/></p></InfoDetails>

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Heatmap time period">
        {HEATMAP_RANGE_OPTIONS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={heatmapRange === key}
            onClick={() => setHeatmapRange(key)}
            className={`touch-manipulation rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
              heatmapRange === key
                ? "bg-blue-600 text-white"
                : "border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div
          className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:text-amber-100"
          role="alert"
        >
          {error}
        </div>
      )}

      {loading && tree.length === 0 && !error && (
        <div className="flex h-[520px] items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100/90 dark:bg-zinc-950/50 text-sm text-slate-500 dark:text-zinc-500">
          Loading heatmap…
        </div>
      )}

      {!loading && tree.length === 0 && !error && (
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100/90 dark:bg-zinc-950/50 px-4 py-8 text-center text-sm text-slate-500 dark:text-zinc-500">
          No heatmap data.
        </div>
      )}

      {tree.length > 0 && (
        <>
        <p className="mb-2 text-xs text-slate-500 lg:hidden">Scroll horizontally to explore the full-size heatmap.</p>
        <div className="w-full overflow-x-auto rounded-xl border border-slate-300 bg-slate-200 dark:border-zinc-800 dark:bg-[#050506]" tabIndex={0} role="region" aria-label="Scrollable full-size heatmap">
          <div className="w-full min-w-[960px] p-1 sm:p-2" style={{height:"max(600px, min(72vh, 700px))"}}>
          <ResponsiveContainer width="100%" height="100%">
            <Treemap
              key={`${heatmapRange}-${treemapEpoch}`}
              data={tree as never}
              dataKey="size"
              type="flat"
              stroke="transparent"
              isAnimationActive={false}
              content={treemapCellContent as never}
            >
              <Tooltip
                content={(props) => (
                  <HeatTooltip {...(props as TooltipProps<number, string>)} periodLabel={periodLabel} />
                )}
              />
            </Treemap>
          </ResponsiveContainer>
          </div>
        </div>
        </>
      )}

      <p className="mt-3 text-center text-[11px] text-slate-600 dark:text-zinc-600">
        Red = down · green = up · gray = missing data · larger tiles = larger |return| vs market cap
        for this period.{" "}
        <span className="text-yellow-500 dark:text-yellow-400">Gold ring</span> = top {TOP_MOVERS_PER_SIDE} gainers,{" "}
        <span className="text-cyan-600 dark:text-cyan-400">cyan ring</span> = top {TOP_MOVERS_PER_SIDE} decliners
        this period. Yahoo Finance (quotes + spark for multi-day ranges).
      </p>
      <DailyMovers tree={dailyTree} onSelect={onSelectSymbol}/>
    </section>
  );
}

const SP500_HEATMAP_API = "/api/sp500-heatmap";

export function Sp500Heatmap({
  onSelectSymbol,
}: {
  onSelectSymbol: (finnhubSymbol: string) => void;
}) {
  return (
    <IndexHeatmap
      apiPath={SP500_HEATMAP_API}
      title="S&P 500 heatmap"
      description="Tile area blends market cap with how large the move was for the selected period (bigger movers get more space; missing data shrinks). Color = sign of that return (1 day uses regular session change; longer ranges use Yahoo spark first→last close). Hover for OHLC; click to run the report. Data refreshes about every hour."
      onSelectSymbol={onSelectSymbol}
    />
  );
}
