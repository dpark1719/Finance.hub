"use client";
import {useState} from "react";
import type {ListingSearchParams} from "@/lib/car-search";
import {kbbResearchLink,listingReference} from "@/lib/car-price-reference";
const money=(v:number)=>v.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
type Sample=NonNullable<ReturnType<typeof listingReference>>;
export function CarPriceReference({query,prices=[],nationwide=null,searchedRadius,busy=false,checked=false}:{query:ListingSearchParams;prices?:number[];nationwide?:Sample|null;searchedRadius?:number;busy?:boolean;checked?:boolean}){
  const observed=listingReference(prices);
  const [year,setYear]=useState(Math.floor((query.yearMin+query.yearMax)/2));
  const refYear=Math.max(query.yearMin,Math.min(query.yearMax,year));
  const benchmark=observed??nationwide;
  return <section className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-zinc-700 dark:bg-zinc-900/60">
    <h3 className="text-sm font-semibold">Market price reference</h3>
    <div className="mt-2 grid gap-3 sm:grid-cols-2">
      <div aria-live="polite">
      {benchmark?<><p className="text-xs font-medium text-slate-500">{observed?`Local sample within ${searchedRadius} mi`:"Nationwide sample · not local"} · MarketCheck</p><p className="mt-1 text-2xl font-semibold tabular-nums">{money(benchmark.median)} <span className="text-sm text-slate-500">median asking price</span></p><p className="mt-1 text-xs">{benchmark.n} matching recent listings · {money(benchmark.low)}–{money(benchmark.high)}</p><p className="mt-1 text-xs text-slate-500">Selected model, years, mileage, fuel, condition and price bounds. Asking prices, not completed sales or a KBB appraisal.</p>{!observed&&<p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Fewer than 3 nearby matches; national reference excludes distance only. No national vehicles are shown as local.</p>}</>:<><p className="mt-1 text-sm font-medium">{busy?"Checking matching dealer prices…":checked?"Insufficient matching listings to estimate a market price.":"Search dealers to calculate a market price from recent matching listings."}</p><p className="mt-1 text-xs text-slate-500">No generic depreciation estimate is shown; it could significantly misprice this vehicle.</p></>}
      {prices.length>0&&prices.length<3&&<p className="mt-2 text-xs text-slate-500">Local verified {prices.length===1?"listing":"listings"}: {prices.map(money).join(" · ")} ({prices.length} total within {searchedRadius} mi; not a reliable median).</p>}
      </div>
      <div className="rounded-lg border bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950">
        <p className="font-semibold">Kelley Blue Book® lookup (optional)</p>
        <label className="mt-2 flex items-center gap-2">Research year <select className="rounded border bg-transparent p-1" value={refYear} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:query.yearMax-query.yearMin+1},(_,i)=>query.yearMax-i).map(y=><option key={y}>{y}</option>)}</select></label>
        <a href={kbbResearchLink(query.make,query.model,refYear)} target="_blank" rel="noreferrer" className="mt-2 block font-semibold text-blue-700 underline dark:text-blue-300">Look up {refYear} {query.make} {query.model} on KBB ↗</a>
        <p className="mt-1 text-slate-500">Select exact trim, mileage and ZIP {query.zip} on KBB. <a href="https://www.kbb.com/car-values/" target="_blank" rel="noreferrer" className="underline">Open valuation tool ↗</a></p>
      </div>
    </div>
  </section>;
}
