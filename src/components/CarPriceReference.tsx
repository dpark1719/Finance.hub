"use client";
import {useState} from "react";
import type {ListingSearchParams} from "@/lib/car-search";
import {kbbResearchLink,listingReference,modeledVehicleReference} from "@/lib/car-price-reference";
const money=(v:number)=>v.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
export function CarPriceReference({query,prices=[]}:{query:ListingSearchParams;prices?:number[]}){
  const range=modeledVehicleReference(query);
  const observed=listingReference(prices);
  const [year,setYear]=useState(Math.floor((query.yearMin+query.yearMax)/2));
  const refYear=Math.max(query.yearMin,Math.min(query.yearMax,year));
  return <section className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-zinc-700 dark:bg-zinc-900/60">
    <h3 className="text-sm font-semibold">Price reference before searching</h3>
    <div className="mt-2 grid gap-3 sm:grid-cols-2">
      <div><p className="text-xs text-slate-500">Finance Hub model-year estimate · not KBB</p>
      {range?<><p className="mt-1 text-lg font-semibold tabular-nums">{money(range.low)}{range.low!==range.high&&` – ${money(range.high)}`}</p><p className="text-xs text-slate-500">MSRP/depreciation estimate for supported model years. Not adjusted for trim, fuel, condition, ZIP or odometer; not a dealer quote.</p></>:<p className="mt-1 text-sm">No reliable model estimate for this selection.</p>}
      {observed&&<div className="mt-3 border-t pt-2 text-xs dark:border-zinc-700"><p className="font-semibold">Current dealer asking-price sample: {money(observed.median)} median</p><p>{observed.n} matching listings · {money(observed.low)}–{money(observed.high)}. Sample is limited by your selected price and mileage filters; not a sale-price appraisal.</p></div>}
      </div>
      <div className="rounded-lg border bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950">
        <p className="font-semibold">Kelley Blue Book® Fair Purchase Price</p>
        <p className="mt-1 text-slate-500">KBB&apos;s actual valuation is not available in-app without licensed data access. It depends on a specific year, trim, mileage, condition and ZIP.</p>
        <label className="mt-2 flex items-center gap-2">Research year <select className="rounded border bg-transparent p-1" value={refYear} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:query.yearMax-query.yearMin+1},(_,i)=>query.yearMax-i).map(y=><option key={y}>{y}</option>)}</select></label>
        <a href={kbbResearchLink(query.make,query.model,refYear)} target="_blank" rel="noreferrer" className="mt-2 block font-semibold text-blue-700 underline dark:text-blue-300">Look up {refYear} {query.make} {query.model} on KBB ↗</a>
        <p className="mt-1">Confirm actual mileage and ZIP {query.zip} on KBB. <a href="https://www.kbb.com/car-values/" target="_blank" rel="noreferrer" className="underline">Open valuation tool ↗</a></p>
      </div>
    </div>
  </section>;
}
