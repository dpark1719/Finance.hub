"use client";

import { InfoDetails } from "@/components/InfoDetails";
import { useEffect, useRef, useState } from "react";
import { compareDealerPrice } from "@/lib/car-comparison";
import type { searchListings } from "@/lib/marketcheck";
import { parseSearch, type ListingSearchParams } from "@/lib/car-search";
import { buildExactMarketplaceLinks } from "@/lib/car-marketplace-links";
import { CarPriceReference } from "@/components/CarPriceReference";

type Results = Awaited<ReturnType<typeof searchListings>>;
const style =
  "w-full min-w-0 rounded-lg border border-slate-300 bg-transparent p-2 dark:border-zinc-700";
const fmt = (value: number) => value.toLocaleString("en-US");
export function LiveListingsPanel({ budget, initial }: { budget: number; initial?: Partial<ListingSearchParams> }) {
  const [input, setInput] = useState({
    make: initial?.make ?? "",
    model: initial?.model ?? "",
    zip: initial?.zip ?? "",
    yearMin: initial?.yearMin?.toString() ?? "2018",
    yearMax: initial?.yearMax?.toString() ?? String(new Date().getFullYear()),
    priceMin: initial?.priceMin?.toString() ?? "1000",
    priceMax: initial?.priceMax?.toString() ?? "",
    maxMiles: initial?.maxMiles?.toString() ?? "100000",
    radiusMiles: initial?.radiusMiles?.toString() ?? "50",
    condition: initial?.condition ?? "used",
    fuel: initial?.fuel ?? "any",
  });
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ticket = useRef(0);
  const effectiveMax = input.priceMax || String(budget);
  const query = new URLSearchParams({...input,priceMax:effectiveMax});
  const selected = parseSearch(query);
  const external = selected ? buildExactMarketplaceLinks(selected) : [];
  useEffect(() => {
    ticket.current++;
    setData(null);
    setBusy(false);
    setError("");
  }, [effectiveMax]);
  useEffect(() => {
    if (!data) return;
    const expire = () => {
      if (
        Date.now() - Date.parse(data.checkedAt) > 15 * 60000 ||
        data.listings.some(
          (x) => Date.now() - Date.parse(x.seen) > 72 * 3600000,
        )
      ) {
        setData(null);
        setError("Inventory changed or timed out. Run the search again.");
      }
    };
    const t = setInterval(expire, 30000);
    document.addEventListener("visibilitychange", expire);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [data]);
  function field(
    key: keyof typeof input,
    label: string,
    placeholder: string,
    type = "number",
  ) {
    return (
      <label className="min-w-0 text-xs">
        {label}
        <input
          required={key !== "priceMax"}
          type={type}
          className={style + " mt-1"}
          placeholder={placeholder}
          value={input[key]}
          inputMode={key === "zip" ? "numeric" : undefined}
          onChange={(e) => {
            ticket.current++;
            setData(null);
            setBusy(false);
            setError("");
            setInput({ ...input, [key]: e.target.value });
          }}
        />
      </label>
    );
  }
  return (
    <section id="live-car-search" className="scroll-mt-24 rounded-xl border p-5 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Search exact dealer inventory</h2>
      <p className="mt-1 text-sm">
        Search any make and model, independently of our estimate catalog. Only
        priced vehicles seen within 72 hours with a dealer link and recorded
        mileage are shown.
      </p>
      <form
        className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const id = ++ticket.current;
          setBusy(true);
          setError("");
          setData(null);
          try {
            if(!selected){setError("Check ZIP, make/model, dates, mileage, price and radius.");return;}
            const res = await fetch("/api/car-listings?" + query, {
              cache: "no-store",
            });
            const payload = await res.json();
            if (id !== ticket.current) return;
            if (!res.ok) {
              setError(payload.error || "Search unavailable");
              return;
            }
            setData(payload);
          } catch {
            if (id === ticket.current)
              setError("Search unavailable. Try again.");
          } finally {
            if (id === ticket.current) setBusy(false);
          }
        }}
      >
        {field("make", "Make", "Honda", "text")}
        {field("model", "Model", "Civic", "text")}
        {field("zip", "US ZIP", "53703", "text")}
        {field("radiusMiles", "Radius in miles", "25, 50, 100 or 200")}
        {field("yearMin", "First year", "2018")}
        {field("yearMax", "Last year", "Current")}
        {field("priceMin", "Min price ($)", "1000")}
        {field("priceMax", "Max price ($)", fmt(budget))}
        {field("maxMiles", "Max odometer (mi)", "100000")}
        <label className="text-xs">Condition<select className={style+" mt-1"} value={input.condition} onChange={e=>{ticket.current++;setData(null);setBusy(false);setError("");setInput({...input,condition:e.target.value as typeof input.condition})}}><option value="used">Used</option><option value="new">New</option></select></label>
        <label className="text-xs">Fuel<select className={style+" mt-1"} value={input.fuel} onChange={e=>{ticket.current++;setData(null);setBusy(false);setError("");setInput({...input,fuel:e.target.value as typeof input.fuel})}}><option value="any">Any</option><option value="gas">Gas</option><option value="hybrid">Hybrid</option><option value="electric">Electric</option></select></label>
        <button
          disabled={busy}
          className="self-end rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white"
        >
          {busy ? "Checking…" : "Search dealers"}
        </button>
        <InfoDetails label="Search limits" className="col-span-2 self-end"><p>
          Blank maximum uses the recommended tier (${fmt(budget)}).<br /> Radius
          choices are 25, 50, 100 or 200 miles.<br /> Dealer feed capped at 100 miles; marketplace links retain the selected radius.
        </p></InfoDetails>
      </form>
      {selected && <>
        <CarPriceReference key={query.toString()} query={selected} prices={data?.listings.map(x=>x.price)} nationwide={data?.nationwide} searchedRadius={data?.searchedRadius} busy={busy} checked={!!data||!!error}/>
        <div className="mt-3 rounded-lg border p-3 text-xs dark:border-zinc-700">
          <p className="font-medium">Selected search: {selected.yearMin}–{selected.yearMax} {selected.make} {selected.model} · {selected.condition} · ${fmt(selected.priceMin)}–${fmt(selected.priceMax)} · ≤{fmt(selected.maxMiles)} mi · {selected.radiusMiles} mi from {selected.zip}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">{external.map(link=><a key={link.id} className="rounded-lg border px-3 py-2 text-blue-700 dark:border-zinc-700 dark:text-blue-300" href={link.href} target="_blank" rel="noreferrer"><span className="block font-semibold">{link.label} ↗</span>{link.note&&<span className="mt-1 block text-slate-500">{link.note}</span>}</a>)}</div>
          <InfoDetails label="About marketplace results"><p>Dealers frequently publish the same car across marketplaces.<br /> Compare VINs, not listing counts.<br /> Each site can adjust filters or include sponsored/delivery listings; double-check its active filters, including fuel.<br /> Our dealer search independently checks the requested criteria.</p></InfoDetails>
        </div>
      </>}
      <div aria-live="polite" className="mt-3 text-sm">
        {error && <p>{error}</p>}
        {data && (
          <>
            <p>
              MarketCheck · Checked {new Date(data.checkedAt).toLocaleString()}{" "}
              · within {data.searchedRadius} mi · {data.listings.length} matches from {data.examined} records
              checked.<br /> Results may be cached for 15 minutes.<br /> Confirm
              availability with the dealer.
            </p>
            {!data.listings.length && (
              <p>
                No recent exact matches in the local dealer sample. Marketplace links retain the full selected radius.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {data.listings.map((x) => {
                const comparison = compareDealerPrice(x,data.listings);
                return (
                <a
                  key={x.id}
                  className="mt-2 rounded-lg border p-3 hover:border-blue-500 dark:border-zinc-700"
                  href={x.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <strong>
                    {x.year} {x.make} {x.model} {x.trim ?? ""} · ${fmt(x.price)}
                  </strong>
                  <p>
                    {fmt(x.miles)} mi · {Math.round(x.dist)} mi away · Seen{" "}
                    {x.seen.slice(0, 10)}
                  </p>
                  {comparison ? <p className="mt-1 text-xs">{Math.abs(comparison.relativePct).toFixed(1)}% {comparison.relativePct <= 0 ? "below" : "above"} median asking price (${fmt(comparison.median)}) among {comparison.samples} similar listings in this search.<br /> Not a valuation.</p> : <p className="mt-1 text-xs text-slate-500">Insufficient comparable listings for a price comparison.</p>}
                  <p className="text-blue-700 underline dark:text-blue-300">
                    {x.dealer || "Dealer listing"} ↗
                  </p>
                </a>
              );})}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
