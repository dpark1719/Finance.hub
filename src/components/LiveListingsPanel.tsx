"use client";

import { useState } from "react";

type Listing = {
  id: string;
  make: string;
  model: string;
  year: number;
  price: number;
  mileage: number | null;
  dealerName: string | null;
  city: string | null;
  state: string | null;
  vdpUrl: string;
};

type ListingSearchResult =
  | { ok: true; listings: Listing[] }
  | { ok: false; reason: "not_configured" | "rate_limited" | "error" };

function fmtMoney(n: number): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

/** On-demand (not eager-loaded) live listing check for one finder card — MarketCheck's
 * free tier is rate-limited, so this only fires when the user actually clicks it,
 * not for all ~120 cards on page load. Falls back with a clear message when
 * unconfigured, rate-limited, or empty, per REVIEW.md's documented fallback plan. */
export function LiveListingsPanel(props: {
  make: string;
  model: string;
  yearMin: number;
  yearMax: number;
  zip: string;
  priceMin: number;
  priceMax: number;
  fuel: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const [result, setResult] = useState<ListingSearchResult | null>(null);

  const check = async () => {
    setState("loading");
    try {
      const qs = new URLSearchParams({
        make: props.make,
        model: props.model,
        yearMin: String(props.yearMin),
        yearMax: String(props.yearMax),
        zip: props.zip,
        priceMin: String(props.priceMin),
        priceMax: String(props.priceMax),
        fuel: props.fuel,
      });
      const res = await fetch(`/api/car-listings?${qs.toString()}`);
      const data = (await res.json()) as ListingSearchResult;
      setResult(data);
    } catch {
      setResult({ ok: false, reason: "error" });
    } finally {
      setState("done");
    }
  };

  if (state === "idle") {
    return (
      <button
        type="button"
        onClick={check}
        className="mt-2 w-full rounded-lg border border-dashed border-slate-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-400 transition hover:border-slate-400 dark:hover:border-zinc-500 hover:text-slate-800 dark:hover:text-zinc-200"
      >
        Check live listings (MarketCheck)
      </button>
    );
  }

  if (state === "loading") {
    return (
      <p className="mt-2 text-center text-xs text-slate-500 dark:text-zinc-500">Checking live inventory…</p>
    );
  }

  if (!result || !result.ok) {
    const reason = !result ? "error" : result.reason;
    const message =
      reason === "not_configured"
        ? "Live listings not configured for this deployment."
        : reason === "rate_limited"
          ? "Live listing search is rate-limited right now — try again shortly, or use the marketplace search link above."
          : "Couldn't reach live listings — use the marketplace search link above instead.";
    return <p className="mt-2 text-center text-xs text-slate-500 dark:text-zinc-500">{message}</p>;
  }

  if (result.listings.length === 0) {
    return (
      <p className="mt-2 text-center text-xs text-slate-500 dark:text-zinc-500">
        No live listings found for this range — showing the estimate above instead.
      </p>
    );
  }

  return (
    <div className="mt-2 space-y-1.5">
      {result.listings.slice(0, 3).map((l) => (
        <a
          key={l.id}
          href={l.vdpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 px-2.5 py-1.5 text-xs transition hover:border-slate-300 dark:hover:border-zinc-600"
        >
          <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-zinc-300">
            {l.year} {l.make} {l.model}
            {l.mileage != null ? ` · ${fmtMoney(l.mileage)} mi` : ""}
            {l.dealerName ? ` · ${l.dealerName}` : ""}
          </span>
          <span className="ml-2 shrink-0 font-mono font-semibold text-blue-400">${fmtMoney(l.price)}</span>
        </a>
      ))}
    </div>
  );
}
