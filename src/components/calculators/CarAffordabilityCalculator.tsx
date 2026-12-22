"use client";

import { InfoDetails } from "@/components/InfoDetails";

import { useCallback, useMemo, useState } from "react";
import { LiveListingsPanel } from "@/components/LiveListingsPanel";
import type { ListingSearchParams } from "@/lib/car-search";
import {
  CARS,
  CAR_TYPES,
  computeTiers,
  estimateOwnership,
  estimateUpfrontCosts,
  getRate,
  uniqueMakes,
  usedCarPrice,
  usedCarPriceBasis, CAR_PRICE_STUDY_URL, LEXUS_ES_HYBRID_PRICE_SOURCE, CAR_PRICE_CALIBRATED_AT,
  type CarModel,
  type CarType,
  type CreditTier,
  type FuelType,
} from "@/lib/car-data";
import {
  buildPeerMarketplaceSingleLink,
  buildExactMarketplaceLinks,
  CRAIGSLIST_SITE_OPTIONS,
  listingPriceSearchBand,
  pickPeerMarketplace,
} from "@/lib/car-marketplace-links";
import { kbbResearchLink } from "@/lib/car-price-reference";
import { formatMoney } from "@/lib/calculator-math";

export type CarAffordabilityState = {
  carIncomeStr: string;
  setCarIncomeStr: (v: string) => void;
  carDebtsStr: string;
  setCarDebtsStr: (v: string) => void;
  carDownStr: string;
  setCarDownStr: (v: string) => void;
  carCredit: CreditTier;
  setCarCredit: (v: CreditTier) => void;
  carTermStr: string;
  setCarTermStr: (v: string) => void;
  finderOpen: boolean;
  setFinderOpen: (v: boolean) => void;
  finderTier: number;
  setFinderTier: (v: number) => void;
  finderMake: string;
  setFinderMake: (v: string) => void;
  finderType: CarType | "any";
  setFinderType: (v: CarType | "any") => void;
  finderCondition: "new" | "used" | "any";
  setFinderCondition: (v: "new" | "used" | "any") => void;
  finderMaxYear: number;
  setFinderMaxYear: (v: number) => void;
  finderMinYear: number;
  setFinderMinYear: (v: number) => void;
  finderFuel: FuelType | "any";
  setFinderFuel: (v: FuelType | "any") => void;
  finderSort: "monthly" | "price" | "mpg";
  setFinderSort: (v: "monthly" | "price" | "mpg") => void;
  finderZipStr: string;
  setFinderZipStr: (v: string) => void;
  showPeerMarketplaces: boolean;
  setShowPeerMarketplaces: (v: boolean) => void;
  peerCraigslistSite: string;
  setPeerCraigslistSite: (v: string) => void;
};

// Year-band width for grouping used-car estimates — matches nothing observed,
// just buckets the depreciation curve into readable 3-year chunks.
const YEAR_BAND_SIZE = 3;
const currentYear = new Date().getFullYear();

type FinderRow = {
  car: CarModel;
  isUsed: boolean;
  yearMin: number;
  yearMax: number;
  priceMin: number;
  priceMax: number;
  monthlyMin: number;
  monthlyMax: number;
};

export function CarAffordabilityCalculator(props: CarAffordabilityState) {
  const {
    carIncomeStr,
    setCarIncomeStr,
    carDebtsStr,
    setCarDebtsStr,
    carDownStr,
    setCarDownStr,
    carCredit,
    setCarCredit,
    carTermStr,
    setCarTermStr,
    finderOpen,
    setFinderOpen,
    finderTier,
    setFinderTier,
    finderMake,
    setFinderMake,
    finderType,
    setFinderType,
    finderCondition,
    setFinderCondition,
    finderMaxYear,
    setFinderMaxYear,
    finderMinYear,
    setFinderMinYear,
    finderFuel,
    setFinderFuel,
    finderSort,
    setFinderSort,
    finderZipStr,
    setFinderZipStr,
    showPeerMarketplaces,
    setShowPeerMarketplaces,
    peerCraigslistSite,
    setPeerCraigslistSite,
  } = props;

  const [locating, setLocating] = useState(false);
  const [finderModel,setFinderModel]=useState("any");
  const [liveSelection,setLiveSelection]=useState<{key:number;params:Partial<ListingSearchParams>}>({key:0,params:{}});
  const [locateError, setLocateError] = useState<string | null>(null);

  const useMyLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setLocateError("Geolocation isn't supported in this browser.");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(`/api/geocode/reverse?lat=${latitude}&lon=${longitude}`);
          const data = await res.json().catch(() => ({}));
          if (!res.ok || typeof data.zip !== "string") {
            setLocateError(data.error ?? "Couldn't determine your ZIP code.");
            return;
          }
          setFinderZipStr(data.zip);
        } catch {
          setLocateError("Network error looking up your ZIP code.");
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setLocateError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied — enter your ZIP manually."
            : "Couldn't get your location.",
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  }, [setFinderZipStr]);

  const carIncome = Number(carIncomeStr) || 0;
  const carDebts = Number(carDebtsStr) || 0;
  const carDown = Number(carDownStr) || 0;
  const carTerm = Number(carTermStr) || 60;

  const carTiers = useMemo(
    () => computeTiers(carIncome, carDebts, carDown, carCredit, carTerm),
    [carIncome, carDebts, carDown, carCredit, carTerm],
  );

  const allMakes = useMemo(() => uniqueMakes(), []);

  const finderResults = useMemo(() => {
    const tier = carTiers[finderTier];
    if (!tier) return [];
    const budget = tier.maxCarPrice;
    const rate = getRate(carCredit, false);
    const usedRate = getRate(carCredit, true);

    const results: FinderRow[] = [];
    const bands = new Map<
      string,
      { car: CarModel; years: number[]; prices: number[]; monthlies: number[] }
    >();

    for (const car of CARS) {
      if (finderMake !== "any" && car.make !== finderMake) continue;
      if (finderModel !== "any" && car.id !== finderModel) continue;
      if (finderType !== "any" && !car.types.includes(finderType)) continue;
      if (finderFuel !== "any" && car.fuel !== finderFuel) continue;

      if (finderCondition !== "used") {
        if (currentYear >= finderMinYear && currentYear <= finderMaxYear && car.msrp <= budget && car.years[1] >= currentYear) {
          const costs = estimateOwnership(car.msrp, carDown, rate, carTerm, car, false);
          results.push({
            car,
            isUsed: false,
            yearMin: currentYear,
            yearMax: currentYear,
            priceMin: car.msrp,
            priceMax: car.msrp,
            monthlyMin: costs.total,
            monthlyMax: costs.total,
          });
        }
      }

      if (finderCondition !== "new") {
        for (let yr = Math.max(car.years[0], finderMinYear); yr <= Math.min(car.years[1], currentYear - 1); yr++) {
          if (yr > finderMaxYear) continue;
          const age = currentYear - yr;
          const price = usedCarPrice(car, age);
          if (price > budget) continue;
          const costs = estimateOwnership(price, carDown, usedRate, carTerm, car, true, age);
          const bandIdx = Math.floor(age / YEAR_BAND_SIZE);
          const key = `${car.id}:${bandIdx}`;
          const entry = bands.get(key) ?? { car, years: [], prices: [], monthlies: [] };
          entry.years.push(yr);
          entry.prices.push(price);
          entry.monthlies.push(costs.total);
          bands.set(key, entry);
        }
      }
    }

    for (const entry of bands.values()) {
      results.push({
        car: entry.car,
        isUsed: true,
        yearMin: Math.min(...entry.years),
        yearMax: Math.max(...entry.years),
        priceMin: Math.min(...entry.prices),
        priceMax: Math.max(...entry.prices),
        monthlyMin: Math.min(...entry.monthlies),
        monthlyMax: Math.max(...entry.monthlies),
      });
    }

    switch (finderSort) {
      case "price": results.sort((a, b) => a.priceMin - b.priceMin); break;
      case "mpg": results.sort((a, b) => b.car.mpg - a.car.mpg); break;
      default: results.sort((a, b) => a.monthlyMin - b.monthlyMin);
    }
    return results.slice(0, 120);
  }, [carTiers, finderTier, finderMake, finderModel, finderType, finderCondition, finderFuel, finderSort, finderMinYear, finderMaxYear, carCredit, carDown, carTerm]);

  const sampleCarForTier = useCallback(
    (tierIdx: number) => {
      const tier = carTiers[tierIdx];
      if (!tier) return null;
      const budget = tier.maxCarPrice;
      const candidates = CARS.filter((c) => c.msrp <= budget && c.years[1] >= currentYear);
      if (candidates.length === 0) return null;
      candidates.sort((a, b) => b.msrp - a.msrp);
      return candidates[0];
    },
    [carTiers],
  );

  return (
    <section className="mt-8 space-y-8">
      <div className="grid gap-8 lg:grid-cols-[340px_1fr] lg:items-start">
        {/* Inputs */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Your finances</h2>
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-sm text-slate-600 dark:text-zinc-400">Annual gross income ($)</span>
              <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500" value={carIncomeStr} onChange={(e) => setCarIncomeStr(e.target.value)} />
            </label>
            <label className="block">
              <span className="text-sm text-slate-600 dark:text-zinc-400">Monthly debt payments ($)</span>
              <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500" value={carDebtsStr} onChange={(e) => setCarDebtsStr(e.target.value)} />
              <span className="mt-1 block text-xs text-slate-600 dark:text-zinc-600">Student loans, credit cards, etc.</span>
            </label>
            <label className="block">
              <span className="text-sm text-slate-600 dark:text-zinc-400">Down payment available ($)</span>
              <input type="number" className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500" value={carDownStr} onChange={(e) => setCarDownStr(e.target.value)} />
            </label>
            <label className="block">
              <span className="text-sm text-slate-600 dark:text-zinc-400">Credit score range</span>
              <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500" value={carCredit} onChange={(e) => setCarCredit(e.target.value as CreditTier)}>
                <option value="excellent">Excellent (750+)</option>
                <option value="good">Good (700–749)</option>
                <option value="fair">Fair (650–699)</option>
                <option value="poor">Below 650</option>
              </select>
            </label>
            <label className="block">
              <span className="text-sm text-slate-600 dark:text-zinc-400">Loan term</span>
              <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500" value={carTermStr} onChange={(e) => setCarTermStr(e.target.value)}>
                <option value="36">36 months (3 years)</option>
                <option value="48">48 months (4 years)</option>
                <option value="60">60 months (5 years)</option>
                <option value="72">72 months (6 years)</option>
              </select>
            </label>
          </div>
        </div>

        {/* 3-Tier Results */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">What you can afford</h2>
          <p className="text-sm text-slate-600 dark:text-zinc-400">Based on your income, debts, and credit. Click a tier to find matching cars below.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {carTiers.map((tier, idx) => {
              const sample = sampleCarForTier(idx);
              const isUsed = false;
              const r = getRate(carCredit, isUsed);
              const costs = sample ? estimateOwnership(Math.min(sample.msrp, tier.maxCarPrice), carDown, r, carTerm, sample, isUsed) : null;

              return (
                <button
                  key={tier.label}
                  type="button"
                  onClick={() => { setFinderTier(idx); setFinderOpen(true); }}
                  className={`rounded-xl border p-5 text-left transition hover:border-slate-300 dark:border-zinc-600 ${
                    finderOpen && finderTier === idx
                      ? "border-blue-500/50 bg-blue-500/5"
                      : "border-slate-200 dark:border-zinc-800 bg-[var(--card)]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tier.color }} />
                    <span className="text-sm font-semibold uppercase tracking-wider" style={{ color: tier.color }}>{tier.label}</span>
                  </div>

                  <p className="mt-3 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                    ${formatMoney(tier.maxCarPrice)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-500">max car price</p>

                  <div className="mt-4 space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                      <span>Loan amount</span>
                      <span className="font-mono text-slate-700 dark:text-zinc-300">${formatMoney(tier.loanAmount)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                      <span>Payment ceiling</span>
                      <span className="font-mono text-slate-700 dark:text-zinc-300">${formatMoney(tier.maxMonthlyPayment)}/mo</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                      <span>Interest rate</span>
                      <span className="font-mono text-slate-700 dark:text-zinc-300">{tier.rate}%</span>
                    </div>
                  </div>

                  {costs && sample && (
                    <div className="mt-4 border-t border-slate-200 dark:border-zinc-800 pt-3">
                      <p className="text-xs font-medium text-slate-500 dark:text-zinc-500">Example monthly cash budget</p>
                      <div className="mt-2 space-y-1 text-xs">
                        <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                          <span>Payment</span>
                          <span className="font-mono">${formatMoney(costs.monthlyPayment)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                          <span>Insurance</span>
                          <span className="font-mono">${formatMoney(costs.insurance)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                          <span>Gas / energy</span>
                          <span className="font-mono">${formatMoney(costs.gas)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600 dark:text-zinc-400">
                          <span>Maintenance</span>
                          <span className="font-mono">${formatMoney(costs.maintenance)}</span>
                        </div>
                        <div className="mt-1 flex justify-between border-t border-slate-200 dark:border-zinc-800 pt-1 font-medium text-slate-900 dark:text-white">
                          <span>Monthly cash outlay</span>
                          <span className="font-mono">${formatMoney(costs.total)}/mo</span>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-slate-600 dark:text-zinc-600">
                        e.g. {sample.years[1] >= currentYear ? "New" : ""} {sample.make} {sample.model}
                      </p>
                      <InfoDetails label="Ownership assumptions"><p>
                        Estimated depreciation of ${formatMoney(costs.depreciation)}/mo is separate from cash expenses.<br />
                        Assumes 1,000 mi/mo, $3.50/gal and 13¢/kWh.<br /> Taxes and title are extra.
                      </p></InfoDetails>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <LiveListingsPanel key={liveSelection.key} initial={liveSelection.params} budget={carTiers[1].maxCarPrice}/>
      {/* Car Finder */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)]">
        <button
          type="button"
          onClick={() => setFinderOpen(!finderOpen)}
          className="flex w-full items-center justify-between px-5 py-4 text-left"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Explore estimated ownership costs</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-500">
              2026 catalog · {CARS.length} models — filter by brand, type, new/used, and more
            </p>
          </div>
          <span className="text-lg text-slate-500 dark:text-zinc-500">{finderOpen ? "▾" : "▸"}</span>
        </button>

        {finderOpen && (
          <div className="border-t border-slate-200 dark:border-zinc-800 px-5 py-5">
            {/* Tier selector */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-600 dark:text-zinc-400">Shopping in:</span>
              {carTiers.map((tier, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setFinderTier(idx)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                    finderTier === idx
                      ? "text-slate-900 dark:text-white"
                      : "bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-800 dark:text-zinc-200"
                  }`}
                  style={finderTier === idx ? { backgroundColor: tier.color + "30", color: tier.color, border: `1px solid ${tier.color}50` } : {}}
                >
                  {tier.label} (up to ${formatMoney(tier.maxCarPrice)})
                </button>
              ))}
            </div>

            {/* Filters */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Brand</label>
                <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderMake} onChange={(e) => {setFinderModel("any");setFinderMake(e.target.value)}}>
                  <option value="any">All brands</option>
                  {allMakes.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Specific model
                <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white" value={finderModel} onChange={e=>setFinderModel(e.target.value)}><option value="any">All models</option>{CARS.filter(c=>finderMake==="any"||c.make===finderMake).map(c=><option key={c.id} value={c.id}>{c.make} {c.model}</option>)}</select>
              </label>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Type</label>
                <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderType} onChange={(e) => setFinderType(e.target.value as CarType | "any")}>
                  <option value="any">All types</option>
                  {CAR_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Condition</label>
                <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderCondition} onChange={(e) => setFinderCondition(e.target.value as "new" | "used" | "any")}>
                  <option value="any">New &amp; Used</option>
                  <option value="new">New only</option>
                  <option value="used">Used only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Fuel type</label>
                <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderFuel} onChange={(e) => setFinderFuel(e.target.value as FuelType | "any")}>
                  <option value="any">All fuel types</option>
                  <option value="gas">Gas</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="electric">Electric</option>
                </select>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">ZIP code</label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={5}
                    className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500"
                    aria-label="Marketplace ZIP" value={finderZipStr}
                    onChange={(e) =>
                      setFinderZipStr(e.target.value.replace(/\D/g, "").slice(0, 5))
                    }
                    placeholder="Enter ZIP"
                  />
                  <button
                    type="button"
                    onClick={useMyLocation}
                    disabled={locating}
                    title="Use my location"
                    aria-label="Use my location to fill in ZIP code"
                    className="shrink-0 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-2 text-sm text-slate-600 dark:text-zinc-400 outline-none transition hover:border-blue-500 hover:text-blue-500 disabled:cursor-wait disabled:opacity-60"
                  >
                    {locating ? "…" : "📍"}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-zinc-600">
                  {locateError ?? "Local inventory on dealer sites"}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Year range</label>
                <div className="mt-1 flex gap-1">
                  <input type="number" className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderMinYear} onChange={(e) => setFinderMinYear(Number(e.target.value) || 2010)} min={2010} max={currentYear} />
                  <span className="self-center text-slate-500 dark:text-zinc-500">–</span>
                  <input type="number" className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderMaxYear} onChange={(e) => setFinderMaxYear(Number(e.target.value) || currentYear)} min={2010} max={currentYear} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Sort by</label>
                <select className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-blue-500" value={finderSort} onChange={(e) => setFinderSort(e.target.value as "monthly" | "price" | "mpg")}>
                  <option value="monthly">Monthly cost (low to high)</option>
                  <option value="price">Price (low to high)</option>
                  <option value="mpg">MPG (high to low)</option>
                </select>
              </div>
            </div>

            {/* Results */}
            <div className="mt-5">
              <p className="text-sm">{finderResults.length} estimated vehicle groups</p><InfoDetails label="Price estimates & actual listings"><p>Estimates use model and segment resale data, calibrated {CAR_PRICE_CALIBRATED_AT}. <a className="underline" href={CAR_PRICE_STUDY_URL} target="_blank" rel="noreferrer">Resale study ↗</a><br /> Lexus ES 300h (2018–2020): Dec. 22 nationwide sample of 22 matching dealer listings, $16,998–$28,990; median $23,778. Calibrated against <a className="underline" href={LEXUS_ES_HYBRID_PRICE_SOURCE} target="_blank" rel="noreferrer">model-year price data ↗</a> (asking prices, not sale prices; mileage up to 180,000).<br /> Amounts vary with mileage, condition, trim and location. Use the dealer search for actual current listings.</p></InfoDetails>
              {finderMinYear > finderMaxYear && <p role="alert">Check the year range.</p>}
              {finderResults.length === 0 ? (
                <p className="mt-4 text-center text-sm text-slate-500 dark:text-zinc-500">No vehicles match your filters and budget. Try broadening your search.</p>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {finderResults.map((r, i) => {
                    const typeLabel = r.car.types.map((t) => CAR_TYPES.find((ct) => ct.value === t)?.label ?? t).join(" / ");
                    const tier = carTiers[finderTier];
                    const tierMax = tier?.maxCarPrice ?? r.priceMax;
                    const priceBand = listingPriceSearchBand(r.priceMin, r.priceMax, tierMax);
                    const dealerLinks=buildExactMarketplaceLinks({make:r.car.make,model:r.car.model,zip:finderZipStr,yearMin:r.yearMin,yearMax:r.yearMax,priceMin:priceBand.min,priceMax:priceBand.max,maxMiles:500000,radiusMiles:50,condition:r.isUsed?"used":"new",fuel:finderFuel==="any"?"any":finderFuel});
                    const yearLabel = r.yearMin === r.yearMax ? String(r.yearMin) : `${r.yearMin}–${r.yearMax}`;
                    const upfront = estimateUpfrontCosts(Math.round((r.priceMin + r.priceMax) / 2), finderZipStr);
                    return (
                      <div
                        key={`${r.car.id}-${r.yearMin}-${r.yearMax}-${i}`}
                        className="flex flex-col rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.car.make} {r.car.model}</p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-500">{yearLabel} · {typeLabel}</p>
                          </div>
                          <div className="flex shrink-0 gap-1">
                            {r.car.fuel !== "gas" && (
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.car.fuel === "electric" ? "bg-purple-500/20 text-purple-400" : "bg-teal-500/20 text-teal-400"}`}>
                                {r.car.fuel === "electric" ? "EV" : "Hybrid"}
                              </span>
                            )}
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.isUsed ? "bg-amber-500/20 text-amber-400" : "bg-green-500/20 text-green-400"}`}>
                              {r.isUsed ? "Used" : "New"}
                            </span>
                          </div>
                        </div>
                        <p className="mt-3 font-mono text-lg font-semibold text-slate-900 dark:text-white">
                          {r.priceMin === r.priceMax
                            ? `$${formatMoney(r.priceMin)}`
                            : `$${formatMoney(r.priceMin)}–${formatMoney(r.priceMax)}`}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-500">{r.isUsed?usedCarPriceBasis(r.car)==="market-calibrated"?"Market-calibrated estimate":usedCarPriceBasis(r.car)==="model-calibrated"?"Model-calibrated estimate":"Segment-based estimate":"Estimated MSRP"}</p>
                        <div className="mt-2 flex items-baseline justify-between text-xs">
                          <span className="text-slate-600 dark:text-zinc-400">Monthly cash budget</span>
                          <span className="font-mono font-medium text-blue-400">
                            {r.monthlyMin === r.monthlyMax
                              ? `$${formatMoney(r.monthlyMin)}/mo`
                              : `$${formatMoney(r.monthlyMin)}–${formatMoney(r.monthlyMax)}/mo`}
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between text-xs">
                          <span className="text-slate-500 dark:text-zinc-500">{r.car.types.includes("ev") ? "MPGe" : "MPG"}</span>
                          <span className="font-mono text-slate-600 dark:text-zinc-400">{r.car.mpg}</span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between text-xs">
                          <span className="text-slate-500 dark:text-zinc-500">Est. upfront (tax + title)</span>
                          <span className="font-mono text-slate-600 dark:text-zinc-400">${formatMoney(upfront.total)}</span>
                        </div>
                        <div className="mt-3 border-t border-slate-200 dark:border-zinc-800 pt-3">
                          <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                            Search live listings
                          </p>
                          <a href="#live-car-search" className="mb-2 block rounded-lg border border-blue-400 p-2 text-center text-xs font-semibold text-blue-600 dark:text-blue-300" onClick={()=>setLiveSelection(x=>({key:x.key+1,params:{make:r.car.make,model:r.car.model,zip:finderZipStr,yearMin:r.yearMin,yearMax:r.yearMax,priceMin:0,priceMax:tierMax,condition:r.isUsed?"used":"new",fuel:finderFuel==="any"?"any":finderFuel}}))}>Use model, years &amp; budget in exact inventory search</a>
                          <p className="mb-2 text-xs text-slate-500">Reference above is our model, not KBB. <a className="underline text-blue-700 dark:text-blue-300" href={kbbResearchLink(r.car.make,r.car.model,Math.floor((r.yearMin+r.yearMax)/2))} target="_blank" rel="noreferrer">Check KBB value for {Math.floor((r.yearMin+r.yearMax)/2)} ↗</a></p>
                          {/^\d{5}$/.test(finderZipStr) ? <><p className="mb-2 text-xs text-slate-500">Approx. ${formatMoney(priceBand.min)}–${formatMoney(priceBand.max)} search range · 50 mi</p><div className="grid gap-1">{dealerLinks.map(link=><a key={link.id} href={link.href} target="_blank" rel="noreferrer" className="rounded-lg border px-2 py-2 text-center text-xs font-semibold text-blue-700 dark:border-zinc-700 dark:text-blue-300">{link.label} ↗{link.note&&<span className="block font-normal text-slate-500">{link.note}</span>}</a>)}</div><p className="mt-2 text-xs text-slate-500">Compare VINs across sites to avoid double-counting. Confirm active filters.</p></> : <p>Enter a five-digit ZIP above.</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Peer marketplaces (Craigslist / Facebook) — opt-in */}
      <div className="mt-6 rounded-xl border border-amber-300/80 bg-amber-50/90 dark:border-amber-900/40 dark:bg-[var(--card)]">
        <div className="border-b border-amber-200 dark:border-amber-900/30 px-5 py-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 text-amber-500 focus:ring-amber-500/40"
              checked={showPeerMarketplaces}
              onChange={(e) => setShowPeerMarketplaces(e.target.checked)}
            />
            <span>
              <span className="block text-sm font-semibold text-amber-950 dark:text-amber-200/95">
                Show peer-to-peer search links (Craigslist &amp; Facebook Marketplace)
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-slate-500 dark:text-zinc-500">
                Private-party listings are unverified. Meet safely, confirm price and title/VIN before paying.
                Facebook does not support min-price filters in the URL—ignore unrealistic prices.
              </span>
            </span>
          </label>
        </div>

        {showPeerMarketplaces && /^\d{5}$/.test(finderZipStr) && (
          <div className="px-5 py-5">
            <div className="max-w-md">
              <label className="block text-xs font-medium text-slate-500 dark:text-zinc-500">Craigslist region</label>
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-amber-600/60"
                value={peerCraigslistSite}
                onChange={(e) => setPeerCraigslistSite(e.target.value)}
              >
                {CRAIGSLIST_SITE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label} ({o.value}.craigslist.org)
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-zinc-600">
                Defaults from your ZIP when you enable this section; change if you shop outside that area.
                Craigslist search uses min/max price to reduce obvious $1 / $999 bait.
              </p>
            </div>

            {finderResults.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-500 dark:text-zinc-500">
                Use the finder above with results first—peer links use the same filters and tier cap.
              </p>
            ) : (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {finderResults.map((r, i) => {
                  const typeLabel = r.car.types
                    .map((t) => CAR_TYPES.find((ct) => ct.value === t)?.label ?? t)
                    .join(" / ");
                  const tier = carTiers[finderTier];
                  const tierMax = tier?.maxCarPrice ?? r.priceMax;
                  const peerWhich = pickPeerMarketplace(r.car.id, r.yearMin);
                  const yearLabel = r.yearMin === r.yearMax ? String(r.yearMin) : `${r.yearMin}–${r.yearMax}`;
                  const peerLink =
                    r.isUsed
                      ? buildPeerMarketplaceSingleLink(peerWhich, {
                          make: r.car.make,
                          model: r.car.model,
                          yearMin: r.yearMin,
                          yearMax: r.yearMax,
                          maxPrice: tierMax,
                          craigslistSubdomain: peerCraigslistSite,
                          rowIsUsed: r.isUsed,
                          fuel: r.car.fuel,
                          primaryBodyType: r.car.types[0] ?? "sedan",
                          estimatedPriceMin: r.priceMin,
                          estimatedPriceMax: r.priceMax,
                        })
                      : null;
                  return (
                    <div
                      key={`peer-${r.car.id}-${r.yearMin}-${r.yearMax}-${i}`}
                      className="flex flex-col rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {r.car.make} {r.car.model}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-500">
                            {yearLabel} · {typeLabel}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            r.isUsed ? "bg-amber-500/20 text-amber-400" : "bg-zinc-600/40 text-slate-600 dark:text-zinc-400"
                          }`}
                        >
                          {r.isUsed ? "Used" : "New"}
                        </span>
                      </div>
                      {!peerLink ? (
                        <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-zinc-500">
                          Peer listings are almost always <span className="text-slate-600 dark:text-zinc-400">used</span>. Use dealer
                          links above for new cars, or include used vehicles in the finder.
                        </p>
                      ) : (
                        <div className="mt-3 border-t border-slate-200 dark:border-zinc-800 pt-3">
                          <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-zinc-500">
                            Peer search (filtered)
                          </p>
                          <a
                            href={peerLink.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex w-full flex-col items-center justify-center rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950/60 px-3 py-3 text-center text-xs font-semibold leading-snug text-amber-400/95 transition hover:border-amber-700/50 hover:bg-slate-200 dark:bg-zinc-800 hover:text-amber-300"
                          >
                            <span>Open on {peerLink.label}</span>
                            <span className="mt-1 text-[10px] font-normal text-slate-500 dark:text-zinc-500">
                              {peerLink.id==="craigslist"?"Model, year and price passed to Craigslist.":"Model/year keyword only; set price and location manually on Facebook."}
                            </span>
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
