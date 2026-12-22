"use client";
import { useEffect, useRef, useState } from "react";
import { compareDealerPrice } from "@/lib/car-comparison";
import type { searchListings } from "@/lib/marketcheck";

type Results = Awaited<ReturnType<typeof searchListings>>;
const style =
  "w-full min-w-0 rounded-lg border border-slate-300 bg-transparent p-2 dark:border-zinc-700";
const fmt = (value: number) => value.toLocaleString("en-US");
export function LiveListingsPanel({ budget }: { budget: number }) {
  const [input, setInput] = useState({
    make: "",
    model: "",
    zip: "",
    yearMin: "2018",
    yearMax: String(new Date().getFullYear()),
    priceMin: "1000",
    priceMax: "",
    maxMiles: "100000",
    radiusMiles: "50",
  });
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ticket = useRef(0);
  const effectiveMax = input.priceMax || String(budget);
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
    <section className="rounded-xl border p-5 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Search used dealer inventory</h2>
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
            const query = new URLSearchParams({
              ...input,
              priceMax: effectiveMax,
              condition: "used",
              fuel: "any",
            });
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
        <button
          disabled={busy}
          className="self-end rounded-lg bg-blue-700 px-3 py-2 text-sm font-medium text-white"
        >
          {busy ? "Checking…" : "Search dealers"}
        </button>
        <p className="col-span-2 self-end text-xs">
          Blank maximum uses the recommended tier (${fmt(budget)}). Radius
          choices are 25, 50, 100 or 200 miles.
        </p>
      </form>
      <div aria-live="polite" className="mt-3 text-sm">
        {error && <p>{error}</p>}
        {data && (
          <>
            <p>
              MarketCheck · Checked {new Date(data.checkedAt).toLocaleString()}{" "}
              · {data.listings.length} matches from {data.examined} records
              checked. Results may be cached for 15 minutes. Confirm
              availability with the dealer.
            </p>
            {!data.listings.length && (
              <p>
                No recent exact matches in this sample. Check the model spelling
                or expand the search area.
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
                  {comparison ? <p className="mt-1 text-xs">{Math.abs(comparison.relativePct).toFixed(1)}% {comparison.relativePct <= 0 ? "below" : "above"} median asking price (${fmt(comparison.median)}) among {comparison.samples} similar listings in this search. Not a valuation.</p> : <p className="mt-1 text-xs text-slate-500">Insufficient comparable listings for a price comparison.</p>}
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
