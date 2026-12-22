"use client";

import { InfoDetails } from "@/components/InfoDetails";

import { SentenceText } from "@/components/SentenceText";

import { useSupabaseUser } from "@/lib/hooks/useSupabaseUser";
import LifestyleCityIntro from "@/components/LifestyleCityIntro";
import { debounce } from "@/lib/debounce";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { planBudget } from "@/lib/budget-plan";
import { getCategoryDetail, type CategoryDetail, type CategoryKey } from "@/lib/lifestyle-details";
import { neighborhoodRentEstimate, resolveNeighborhoodZip, neighborhoodNameExamples, neighborhoodPlaceholder, ZORI_SOURCE, ZORI_METHOD, type NeighborhoodRentSnapshot } from "@/lib/neighborhood-rents";
import { internationalAreaNames, internationalNeighborhoodBenchmark, normalizeArea } from "@/lib/international-neighborhood-rents";
import { equivalentSalary } from "@/lib/salary-equivalence";
import { CITIES, computeBudget, stateCovered, rentSource, type CityData } from "@/lib/lifestyle-data";

/* ── Types ────────────────────────────────────────────────────── */

interface BudgetResult {
  city: { id: string; name: string; state: string; country: string };
  income: number;
  household: number;
  budget: {
    grossIncome: number;
    federalTax: number;
    stateTax: number | null;
    stateCovered: boolean;
    shortfall: number;
    localTax: number;
    fica: number;
    totalTax: number;
    effectiveRate: number;
    netIncome: number;
    monthlyNet: number;
    rent: number;
    rentBedrooms: string;
    food: number;
    transportation: number;
    healthcare: number;
    utilities: number;
    insurance: number;
    personal: number;
    totalEssentials: number;
    afterEssentials: number;
    discretionary: number;
    savingsCapacity: number;
    lifestyleTier: string;
    tierColor: string;
  };
  comparisons: Array<{
    id: string;
    name: string;
    state: string;
    country: string;
    monthlyNet: number;
    rent: number;
    totalEssentials: number;
    afterEssentials: number;
    discretionary: number;
    lifestyleTier: string;
    tierColor: string;
  }>;
}

/* ── Helpers ──────────────────────────────────────────────────── */

const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 0 });

const COUNTRY_NAMES: Record<string, string> = {
  US: "United States", GB: "United Kingdom", FR: "France", DE: "Germany",
  NL: "Netherlands", CH: "Switzerland", AT: "Austria", ES: "Spain",
  IT: "Italy", IE: "Ireland", PT: "Portugal", DK: "Denmark", SE: "Sweden",
  NO: "Norway", FI: "Finland", BE: "Belgium", CZ: "Czech Republic",
  PL: "Poland", HU: "Hungary", GR: "Greece", JP: "Japan", KR: "South Korea",
  CN: "China", HK: "Hong Kong", SG: "Singapore", TW: "Taiwan",
  TH: "Thailand", MY: "Malaysia", ID: "Indonesia", PH: "Philippines",
  VN: "Vietnam", IN: "India", AE: "UAE", QA: "Qatar", SA: "Saudi Arabia",
  IL: "Israel", TR: "Turkey", AU: "Australia", NZ: "New Zealand",
  CA: "Canada", MX: "Mexico", BR: "Brazil", AR: "Argentina",
  CO: "Colombia", CL: "Chile", PE: "Peru", PA: "Panama",
  ZA: "South Africa", KE: "Kenya", NG: "Nigeria", EG: "Egypt",
  GH: "Ghana", MA: "Morocco", RO: "Romania", RS: "Serbia",
  HR: "Croatia", BD: "Bangladesh", PK: "Pakistan", KH: "Cambodia",
  OM: "Oman", KW: "Kuwait",
};

const tierLabels: Record<string, string> = {
  struggling: "Struggling",
  tight: "Tight Budget",
  modest: "Modest",
  comfortable: "Comfortable",
  affluent: "Affluent",
};

/* ── Donut Chart (SVG) ────────────────────────────────────────── */

interface DonutSlice { label: string; value: number; color: string }

function DonutChart({ slices, center }: { slices: DonutSlice[]; center: string }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (total === 0) return null;
  const r = 80;
  const cx = 100;
  const cy = 100;
  let cumAngle = -90;

  const paths = slices.filter(s => s.value > 0).map((s) => {
    const angle = (s.value / total) * 360;
    const startAngle = cumAngle;
    const endAngle = cumAngle + angle;
    cumAngle = endAngle;

    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const large = angle > 180 ? 1 : 0;

    return (
      <path
        key={s.label}
        d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`}
        fill={s.color}
        stroke="var(--background)"
        strokeWidth="2"
      >
        <title>{`${s.label}: $${fmt(s.value)}/mo (${Math.round((s.value / total) * 100)}%)`}</title>
      </path>
    );
  });

  return (
    <svg viewBox="0 0 200 200" className="mx-auto h-52 w-52">
      {paths}
      <circle cx={cx} cy={cy} r="50" fill="var(--background)" />
      <text x={cx} y={cy - 6} textAnchor="middle" fill="var(--foreground)" fontSize="11" fontWeight="600">
        {center}
      </text>
      <text x={cx} y={cy + 12} textAnchor="middle" fill="var(--muted)" fontSize="9">
        /month
      </text>
    </svg>
  );
}

/* ── Main Page ────────────────────────────────────────────────── */

export default function LifestylePage() {
  const [cityQuery, setCityQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState<CityData | null>(null);
  const [neighborhoodName,setNeighborhoodName]=useState("");
  const [neighborhoodZip,setNeighborhoodZip]=useState("");
  const [neighborhoodSnapshot,setNeighborhoodSnapshot]=useState<NeighborhoodRentSnapshot|null>(null);
  const [neighborhoodErr,setNeighborhoodErr]=useState("");
  const [income, setIncome] = useState<number | "">("");
  const [household, setHousehold] = useState(1);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BudgetResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<CategoryKey>>(new Set());
  const [budgetOverrides, setBudgetOverrides] = useState<Partial<Record<CategoryKey, number>>>({});
  const [scenarioName, setScenarioName] = useState("");
  const [scenarios, setScenarios] = useState<{ id: string; name: string; updated_at: string }[]>([]);
  const [scenarioMsg, setScenarioMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const incomeRef = useRef<HTMLInputElement>(null);
  const resultsHeroRef = useRef<HTMLDivElement>(null);
  const rankedDestination = useRef<string | null>(null);
  const { user, ready, configured } = useSupabaseUser();
  const draftHydrating = useRef(false);

  const saveDraft = useMemo(
    () =>
      debounce((payload: Record<string, unknown>) => {
        void fetch("/api/me/lifestyle/draft", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        }).catch(() => {});
      }, 750),
    [],
  );

  const loadScenarios = useCallback(async () => {
    if (!user || !configured) return;
    const res = await fetch("/api/me/lifestyle/scenarios");
    const data = (await res.json()) as { scenarios?: { id: string; name: string; updated_at: string }[] };
    if (res.ok && data.scenarios) setScenarios(data.scenarios);
  }, [user, configured]);

  useEffect(() => {
    if (!ready || !user || !configured) return;
    void loadScenarios();
  }, [ready, user, configured, loadScenarios]);

  useEffect(() => {
    if (!ready || !user || !configured) return;
    let cancelled = false;
    draftHydrating.current = true;
    void fetch("/api/me/lifestyle/draft")
      .then((r) => r.json())
      .then((d: { payload?: Record<string, unknown> }) => {
        if (cancelled) return;
        const p = d.payload ?? {};
        if (typeof p.cityQuery === "string") setCityQuery(p.cityQuery);
        if (typeof p.cityId === "string") {
          const c = CITIES.find((x) => x.id === p.cityId);
          if (c) {
            setBudgetOverrides({});
    setCompareId("");
    setSelectedCity(c);
            setCityQuery(
              c.country === "US" ? `${c.name}, ${c.state}` : `${c.name}, ${COUNTRY_NAMES[c.country] ?? c.country}`,
            );
          }
        }
        setNeighborhoodName(typeof p.neighborhoodName==="string"?p.neighborhoodName.slice(0,100):"");
        setNeighborhoodZip(typeof p.neighborhoodZip==="string"?p.neighborhoodZip:"");
        if (typeof p.income === "number" && Number.isFinite(p.income)) setIncome(p.income);
        if (p.income === "" || p.income === null) setIncome("");
        if (typeof p.household === "number") setHousehold(Math.min(6, Math.max(1, p.household)));
        if (Array.isArray(p.expandedRows)) {
          const next = new Set<CategoryKey>();
          for (const x of p.expandedRows) {
            if (typeof x === "string") next.add(x as CategoryKey);
          }
          setExpandedRows(next);
        }
        if (p.budgetOverrides && typeof p.budgetOverrides === "object" && p.budgetOverrides !== null) {
          const o: Partial<Record<CategoryKey, number>> = {};
          for (const k of Object.keys(p.budgetOverrides) as CategoryKey[]) {
            const v = (p.budgetOverrides as Record<string, unknown>)[k];
            if (typeof v === "number" && Number.isFinite(v)) o[k] = v;
          }
          setBudgetOverrides(o);
        }
        requestAnimationFrame(() => {
          draftHydrating.current = false;
        });
      })
      .catch(() => {
        draftHydrating.current = false;
      });
    return () => {
      cancelled = true;
    };
  }, [ready, user, configured]);

  useEffect(() => {
    if (!ready || !user || !configured) return;
    if (draftHydrating.current) return;
    saveDraft({
      cityQuery,
      cityId: selectedCity?.id ?? null,
      neighborhoodName,neighborhoodZip,
      income,
      household,
      expandedRows: [...expandedRows],
      budgetOverrides,
    });
  }, [
    cityQuery,
    selectedCity,
    neighborhoodName,neighborhoodZip,
    income,
    household,
    expandedRows,
    budgetOverrides,
    ready,
    user,
    configured,
    saveDraft,
  ]);

  const cityLabel = useCallback((c: CityData) => {
    if (c.country === "US") return `${c.name}, ${c.state}`;
    return `${c.name}, ${COUNTRY_NAMES[c.country] ?? c.country}`;
  }, []);

  const filteredCities = useMemo(() => {
    const q = cityQuery.toLowerCase().trim();
    if (!q) return CITIES.slice(0, 100);
    return CITIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        (COUNTRY_NAMES[c.country] ?? "").toLowerCase().includes(q) ||
        c.id.includes(q),
    );
  }, [cityQuery]);

  const selectCity = useCallback((c: CityData) => {
    setBudgetOverrides({});
    setCompareId("");
    setNeighborhoodName("");setNeighborhoodZip("");
    setSelectedCity(c);
    setCityQuery(cityLabel(c));
    setShowDropdown(false);
  }, [cityLabel]);

  const neighborhoodCityId=selectedCity?.id??"";
  useEffect(()=>{
    if(!neighborhoodCityId)return;
    let active=true;
    const load=async()=>{
      try{const r=await fetch("/api/lifestyle/neighborhoods?city="+encodeURIComponent(neighborhoodCityId));if(!r.ok)throw Error("Neighborhood data unavailable");const d=await r.json() as NeighborhoodRentSnapshot;if(active&&d.cityId===neighborhoodCityId){setNeighborhoodSnapshot(d);setNeighborhoodErr("");}}
      catch{if(active){setNeighborhoodSnapshot(null);setNeighborhoodErr("Neighborhood data unavailable. Citywide estimates remain active.");}}
    };void load();return()=>{active=false};
  },[neighborhoodCityId]);
  const localSnapshot=neighborhoodSnapshot?.cityId===selectedCity?.id?neighborhoodSnapshot:null;
  const effectiveZip=neighborhoodZip||resolveNeighborhoodZip(localSnapshot,neighborhoodName);
  const areaOption=localSnapshot?.options.find(x=>x.zip===effectiveZip);
  const internationalArea=useMemo(()=>selectedCity?internationalNeighborhoodBenchmark(selectedCity.id,neighborhoodName,household):null,[selectedCity,neighborhoodName,household]);
  const supportedNames=selectedCity?.country==="US"?(localSnapshot?.options??[]).flatMap(o=>o.label?[o.label.replace(" (example ZIP)","").split(" / ")[0]]:[]):internationalAreaNames(selectedCity?.id??"",household);
  const matchingNames=supportedNames.filter(n=>!neighborhoodName||normalizeArea(n).includes(normalizeArea(neighborhoodName))).slice(0,6);
  const localExamples=selectedCity?neighborhoodNameExamples(selectedCity.id,localSnapshot):{names:[],source:null};
  const calculateCity = useCallback(async (city: CityData, annualIncome: number, size: number) => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(
        `/api/lifestyle?city=${city.id}&income=${annualIncome}&household=${size}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error ?? "Request failed");
        setResult(null);
        return;
      }
      setResult(data as BudgetResult);
    } catch {
      setErr("Network error");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);
  const calculate = useCallback(() => {
    if (selectedCity && income) {
      rankedDestination.current = null;
      void calculateCity(selectedCity, income, household);
    }
  }, [selectedCity, income, household, calculateCity]);

  const exploreRankedCity = useCallback((cityId: string) => {
    const city = CITIES.find(c => c.id === cityId);
    if (!city || !income || loading) return;
    selectCity(city);
    setExpandedRows(new Set());
    rankedDestination.current = city.id;
    void calculateCity(city, income, household);
  }, [income, household, loading, selectCity, calculateCity]);

  useEffect(() => {
    if (result?.city.id !== rankedDestination.current || !resultsHeroRef.current) return;
    rankedDestination.current = null;
    resultsHeroRef.current.scrollIntoView({block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
  }, [result]);

  const toggleRow = useCallback((key: CategoryKey) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const comparisonOptions = useMemo(()=>CITIES.filter(c=>c.id!==selectedCity?.id).sort((a,b)=>a.name.localeCompare(b.name)),[selectedCity]);
  const [compareId, setCompareId] = useState("");
  const otherCity = CITIES.find(c => c.id === compareId);
  const other = result && otherCity ? computeBudget(otherCity, result.income, result.household) : null;
  const bRaw = result && result.city.id === selectedCity?.id && result.income === income && result.household === household ? result.budget : null;
  const areaEstimate=useMemo(()=>bRaw?neighborhoodRentEstimate(bRaw.rent,localSnapshot,effectiveZip):null,[bRaw,localSnapshot,effectiveZip]);
  const adjustedRent=areaEstimate?.estimatedRent??(internationalArea&&bRaw?Math.round(bRaw.rent*internationalArea.ratio):undefined);
  const displayB = useMemo(() => {
    if (!bRaw) return null;
    return { ...bRaw, ...planBudget({...bRaw,rent:adjustedRent??bRaw.rent}, budgetOverrides) };
  }, [bRaw, budgetOverrides, adjustedRent]);

  const equivalent = useMemo(() => otherCity && displayB && selectedCity && stateCovered(selectedCity) ? equivalentSalary(otherCity, household, displayB.afterEssentials) : null, [otherCity, displayB, selectedCity, household]);

  const details = useMemo(() => {
    if (!displayB || !selectedCity) return null;
    const rent=getCategoryDetail("rent",selectedCity,displayB,household);
    if(areaEstimate && bRaw){
      rent.description=`Your plan: $${fmt(displayB.rent)}/mo. ${budgetOverrides.rent!==undefined?"Your own rent override takes priority.":"Uses a ZIP-based rent estimate."} The rental market reference is for all home sizes; it is not a direct quote for your bedroom count.`;
      rent.items.unshift({label:`ZIP ${areaEstimate.zip} typical asking rent (${areaEstimate.date})`,price:`$${fmt(areaEstimate.marketRent)}/mo`,note:`City typical rent: $${fmt(areaEstimate.cityRent)}/mo; ZIP is ${Math.abs((areaEstimate.ratio-1)*100).toFixed(1)}% ${areaEstimate.ratio>=1?"higher":"lower"}. ZIP boundaries may cross neighborhoods.`,href:ZORI_SOURCE},{label:"Neighborhood-adjusted modeled rent",price:`$${fmt(areaEstimate.estimatedRent)}/mo`,note:`City budget $${fmt(bRaw.rent)} × ZIP/city rent ratio; utilities remain separate, and a manual rent override wins.`});
    }
    if(internationalArea && bRaw && adjustedRent!=null){
      rent.description=`Your plan: $${fmt(displayB.rent)}/mo. ${budgetOverrides.rent!==undefined?"Your own rent override takes priority.":"Uses a district/ward rental-market adjustment."}`;
      rent.items.unshift({label:internationalArea.area+" rent benchmark",price:internationalArea.reference,note:internationalArea.description+" · "+internationalArea.date,href:internationalArea.source},{label:"Neighborhood-adjusted modeled rent",price:`$${fmt(adjustedRent)}/mo`,note:`City model $${fmt(bRaw.rent)} × ${internationalArea.ratio.toFixed(3)}; other expenses are unchanged.`});
    }
    return {
      rent,
      food: getCategoryDetail("food", selectedCity, displayB, household),
      transport: getCategoryDetail("transport", selectedCity, displayB, household),
      healthcare: getCategoryDetail("healthcare", selectedCity, displayB, household),
      utilities: getCategoryDetail("utilities", selectedCity, displayB, household),
      insurance: getCategoryDetail("insurance", selectedCity, displayB, household),
      personal: getCategoryDetail("personal", selectedCity, displayB, household),
      discretionary: getCategoryDetail("discretionary", selectedCity, displayB, household),
    };
  }, [displayB, selectedCity, household, areaEstimate, bRaw, budgetOverrides.rent, internationalArea, adjustedRent]);

  const donutSlices: DonutSlice[] = displayB
    ? [
        { label: "Rent", value: displayB.rent, color: "#3b82f6" },
        { label: "Food", value: displayB.food, color: "#22c55e" },
        { label: "Transport", value: displayB.transportation, color: "#f97316" },
        { label: "Healthcare", value: displayB.healthcare, color: "#ef4444" },
        { label: "Utilities", value: displayB.utilities, color: "#8b5cf6" },
        { label: "Insurance", value: displayB.insurance, color: "#ec4899" },
        { label: "Personal", value: displayB.personal, color: "#14b8a6" },
        { label: "Savings", value: displayB.savingsCapacity, color: "#0d9488" },
        { label: "Discretionary", value: displayB.discretionary, color: "#6b7280" },
      ]
    : [];

  return (
    <main className="mx-auto min-h-screen min-w-0 max-w-5xl px-4 py-10 sm:px-6">
      {/* ── Header ──────────────────────────────────────── */}
      <header className="mb-10 border-b border-slate-200 dark:border-zinc-800 pb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-slate-500 dark:text-zinc-500">
          Lifestyle Calculator
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          What can you afford?
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
          Compare living costs and take-home pay in {CITIES.length.toLocaleString("en-US")} cities.
        </p>
      </header>

      {/* ── Search bar (travel-booking style) ─────────── */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/60 p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_180px_100px_auto]">
          {/* City search */}
          <div className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-500">
              City
            </label>
            <input
              aria-label="City"
              onKeyDown={e => {
                if (e.key === "Enter" && showDropdown && filteredCities.length) selectCity(filteredCities[0]);
                if (e.key === "Escape") setShowDropdown(false);
              }}
              ref={inputRef}
              type="text"
              value={cityQuery}
              onChange={(e) => {
                setCityQuery(e.target.value);
                setSelectedCity(null);
                setNeighborhoodName("");setNeighborhoodZip("");setNeighborhoodErr("");
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
              placeholder={`Search ${CITIES.length.toLocaleString("en-US")} cities…`}
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-slate-200 dark:bg-zinc-800/80 px-4 py-3 text-base text-slate-900 dark:text-white outline-none ring-blue-500/30 placeholder:text-slate-600 dark:text-zinc-600 focus:border-blue-500/50 focus:ring-2 sm:text-sm"
            />
            {showDropdown && filteredCities.length > 0 && (
              <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-auto rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl">
                {filteredCities.slice(0,60).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => selectCity(c)}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-800 dark:text-zinc-200 hover:bg-slate-200 dark:bg-zinc-800"
                    >
                      <span className="font-medium">{c.name}</span>
                      <span className="text-slate-500 dark:text-zinc-500">
                        {c.country === "US" ? c.state : COUNTRY_NAMES[c.country] ?? c.country}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Income dropdown */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-500">
              Annual Income
            </label>
            <input ref={incomeRef} type="number" aria-label="Annual income in USD" placeholder="e.g. 85000"
              min={1} max={100000000} value={income}
              onChange={e=>setIncome(e.target.value ? Number(e.target.value) : "")}
              className="w-full rounded-lg border border-slate-300 bg-transparent px-4 py-3 dark:border-zinc-700" />
          </div>

          {/* Household size */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-500">
              Household
            </label>
            <select
              aria-label="Household size" value={household}
              onChange={(e) => setHousehold(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-slate-200 dark:bg-zinc-800/80 px-4 py-3 text-base text-slate-900 dark:text-white outline-none ring-blue-500/30 focus:border-blue-500/50 focus:ring-2 sm:text-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "person" : "people"}
                </option>
              ))}
            </select>
          </div>

          {/* Calculate button */}
          <div className="flex items-end">
            <button
              type="button"
              onClick={calculate}
              disabled={loading || !selectedCity || !income || income < 1 || income > 100000000}
              className="touch-manipulation w-full rounded-lg bg-blue-600 px-6 py-3 text-base font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:text-sm"
            >
              {loading ? "Calculating..." : "Calculate"}
            </button>
          </div>
        </div>
        {selectedCity && <div className="mt-4 border-t border-slate-200 pt-4 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">Refine by neighborhood (optional)</h2>
          <p className="mt-1 text-xs text-slate-500">Enter a supported neighborhood or choose a suggested area.<br /> Matching rent data adjusts your budget immediately; ZIP and ward/district figures are proxies, not exact neighborhood averages. {localExamples.source&&<a className="underline" href={localExamples.source} target="_blank" rel="noreferrer">Local area guide</a>}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium">Neighborhood name
              <input aria-label="Neighborhood name" value={neighborhoodName} maxLength={100} list="neighborhood-example-names" onChange={e=>{setNeighborhoodName(e.target.value);setNeighborhoodZip("");}} placeholder={supportedNames.length?"e.g. "+supportedNames.slice(0,3).join(", "):neighborhoodPlaceholder(selectedCity.id,selectedCity.name,localSnapshot)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-transparent p-2.5 text-sm dark:border-zinc-700"/>
              <datalist id="neighborhood-example-names">{[...new Set([...supportedNames,...localExamples.names])].map(name=><option key={name} value={name}/>)}</datalist>
            </label>
            {selectedCity.country==="US"&& <label className="text-xs font-medium">Neighborhood or ZIP with rent data
              <select aria-label="Neighborhood or ZIP" value={effectiveZip} onChange={e=>{setNeighborhoodZip(e.target.value);const option=localSnapshot?.options.find(o=>o.zip===e.target.value);if(option?.label&&(!neighborhoodName||Boolean(areaOption?.label)))setNeighborhoodName(option.label.replace(" (example ZIP)",""));else if(!e.target.value)setNeighborhoodName("");}} className="mt-1 block w-full rounded-lg border border-slate-300 bg-transparent p-2.5 text-sm dark:border-zinc-700">
                <option value="">Citywide baseline</option>
                {(localSnapshot?.options??[]).map(o=><option key={o.zip} value={o.zip}>{o.label?o.label+" · ":""}{o.zip} · ${fmt(o.marketRent)}/mo</option>)}
              </select>
            </label>}
          </div>
          {matchingNames.length>0&&!areaOption&&!internationalArea&&<div className="mt-2 flex flex-wrap gap-1.5">{matchingNames.map(name=><button type="button" key={name} onClick={()=>{setNeighborhoodName(name);setNeighborhoodZip("");}} className="rounded-full border border-blue-200 px-2 py-1 text-xs text-blue-700 dark:border-blue-900 dark:text-blue-300">{name}</button>)}</div>}
          {internationalArea?<div className="mt-3 rounded-lg border border-blue-200 p-3 text-xs dark:border-blue-900"><p className="font-semibold text-blue-700 dark:text-blue-300">Matched {internationalArea.area} · rent {Math.abs((internationalArea.ratio-1)*100).toFixed(1)}% {internationalArea.ratio>=1?"higher":"lower"} than benchmark</p><p className="mt-1">{internationalArea.reference}. {internationalArea.description} <a className="underline" href={internationalArea.source} target="_blank" rel="noreferrer">Source</a> · {internationalArea.date}.<br /> Other costs remain citywide. {budgetOverrides.rent!==undefined?"Manual rent override takes priority.":""}</p></div>:areaOption && localSnapshot?<div className="mt-3 rounded-lg border p-3 text-xs dark:border-zinc-700"><div className="grid gap-2 sm:grid-cols-3"><p><strong>ZIP {areaOption.zip}</strong><br/>${fmt(areaOption.marketRent)}/mo typical asking rent</p><p><strong>City typical rent</strong><br/>{localSnapshot.cityRent?"$"+fmt(localSnapshot.cityRent)+"/mo":"Not available"}</p><p><strong>Rent difference</strong><br/>{localSnapshot.cityRent?`${((areaOption.marketRent/localSnapshot.cityRent-1)*100).toFixed(1)}% vs city`:"Not comparable"}</p></div><p className="mt-2 text-slate-500"><a href={ZORI_SOURCE} className="underline" target="_blank" rel="noreferrer">Zillow Research</a> · {localSnapshot.date} · <a href={ZORI_METHOD} className="underline" target="_blank" rel="noreferrer">All-home rent methodology</a>. {areaOption.areaSource&&<><a href={areaOption.areaSource} className="underline" target="_blank" rel="noreferrer">Example neighborhood location</a>. </>}The calculator adjusts modeled rent by the ZIP-to-city ratio only when both are available.<br /> Groceries, healthcare and other costs stay citywide; enter actual amounts below to refine them.</p></div>:<p className="mt-2 text-xs text-slate-500">{selectedCity.country!=="US"?(neighborhoodName?"No verified rent benchmark matches this name and household size. Citywide rent remains active; enter your actual rent below after calculating.":supportedNames.length?"Choose a supported district or ward to adjust rent.":"No verified local rent benchmarks here; enter your actual rent after calculating."):neighborhoodErr&&neighborhoodSnapshot===null?neighborhoodErr:localSnapshot?.options.length?(neighborhoodName?"No unique verified match. Select a ZIP with rent data or choose a matching suggestion; rent stays citywide until matched.":"Select an available ZIP or named suggestion for a market-based adjustment."):localSnapshot?"No matching ZIP rent observations; use the citywide estimate or a manual rent.":"Loading local market coverage…"}</p>}
        </div>}
      </div>

      {!displayB && !loading && (
        <LifestyleCityIntro onCitySelect={(cityId) => {
          const city = CITIES.find((c) => c.id === cityId);
          if (!city) return;
          selectCity(city);
          incomeRef.current?.focus();
        }} />
      )}

      {user && configured && (
        <div className="mt-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-900/50 p-4">
          <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">Account · Lifestyle</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
            Your inputs and overrides save automatically. Name a scenario to store a snapshot you can reload later.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario name"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-white sm:max-w-xs"
            />
            <button
              type="button"
              onClick={async () => {
                const name = scenarioName.trim();
                if (!name) return;
                setScenarioMsg(null);
                const payload = {
                  cityQuery,
                  cityId: selectedCity?.id ?? null,
                  neighborhoodName,neighborhoodZip,
                  income,
                  household,
                  expandedRows: [...expandedRows],
                  budgetOverrides,
                };
                const res = await fetch("/api/me/lifestyle/scenarios", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name, payload }),
                });
                const data = (await res.json()) as { error?: string };
                if (!res.ok) {
                  setScenarioMsg(data.error ?? "Could not save");
                  return;
                }
                setScenarioName("");
                setScenarioMsg("Scenario saved.");
                void loadScenarios();
              }}
              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500"
            >
              Save scenario
            </button>
          </div>
          {scenarioMsg && <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400">{scenarioMsg}</p>}
          {scenarios.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs">
              {scenarios.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="text-left font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    onClick={async () => {
                      const res = await fetch(`/api/me/lifestyle/scenarios/${s.id}`);
                      const data = (await res.json()) as {
                        scenario?: { payload?: Record<string, unknown> };
                      };
                      const p = data.scenario?.payload;
                      if (!p || typeof p !== "object") return;
                      if (typeof p.cityQuery === "string") setCityQuery(p.cityQuery);
                      if (typeof p.cityId === "string") {
                        const c = CITIES.find((x) => x.id === p.cityId);
                        if (c) {
                          setBudgetOverrides({});
    setCompareId("");
    setSelectedCity(c);
                          setCityQuery(
                            c.country === "US"
                              ? `${c.name}, ${c.state}`
                              : `${c.name}, ${COUNTRY_NAMES[c.country] ?? c.country}`,
                          );
                        }
                      }
                      setNeighborhoodName(typeof p.neighborhoodName==="string"?p.neighborhoodName.slice(0,100):"");
                      setNeighborhoodZip(typeof p.neighborhoodZip==="string"?p.neighborhoodZip:"");
                      if (typeof p.income === "number") setIncome(p.income);
                      if (p.income === "" || p.income === null) setIncome("");
                      if (typeof p.household === "number") setHousehold(Math.min(6, Math.max(1, p.household)));
                      if (Array.isArray(p.expandedRows)) {
                        const next = new Set<CategoryKey>();
                        for (const x of p.expandedRows) {
                          if (typeof x === "string") next.add(x as CategoryKey);
                        }
                        setExpandedRows(next);
                      }
                      if (p.budgetOverrides && typeof p.budgetOverrides === "object" && p.budgetOverrides !== null) {
                        const o: Partial<Record<CategoryKey, number>> = {};
                        for (const k of Object.keys(p.budgetOverrides) as CategoryKey[]) {
                          const v = (p.budgetOverrides as Record<string, unknown>)[k];
                          if (typeof v === "number" && Number.isFinite(v)) o[k] = v;
                        }
                        setBudgetOverrides(o);
                      }
                      setScenarioMsg(`Loaded “${s.name}”. Run Calculate to refresh API figures if needed.`);
                    }}
                  >
                    {s.name}
                  </button>
                  <button
                    type="button"
                    className="text-red-400 hover:underline"
                    onClick={async () => {
                      await fetch(`/api/me/lifestyle/scenarios/${s.id}`, { method: "DELETE" });
                      void loadScenarios();
                    }}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* ── Error ─────────────────────────────────────── */}
      {err && (
        <div className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {err}
        </div>
      )}

      {/* ── Results ───────────────────────────────────── */}
      {result && displayB && bRaw && (
        <div className="mt-8 space-y-6">
          <div className="space-y-1 text-sm">
            {!bRaw.stateCovered && <p role="alert" className="font-semibold text-amber-700 dark:text-amber-400">State tax unavailable; take-home may be overstated.</p>}
            {result.city.country !== "US" && <p className="text-xs text-amber-700 dark:text-amber-400">International tax: illustrative flat 30%.</p>}
            <InfoDetails label="Budget assumptions"><p>{selectedCity && rentSource(selectedCity)}</p>
            {areaEstimate&&<p className="font-medium">ZIP {effectiveZip} modeled rent: ${fmt(areaEstimate.estimatedRent)}/mo (city baseline ${fmt(bRaw.rent)} × {areaEstimate.ratio.toFixed(3)}). {budgetOverrides.rent!==undefined?"Your manual rent override takes priority.":"Other costs remain citywide."}</p>}
            {internationalArea&&adjustedRent!=null&&<p className="font-medium">{internationalArea.area} modeled rent: ${fmt(adjustedRent)}/mo (city baseline ${fmt(bRaw.rent)} × {internationalArea.ratio.toFixed(3)}). {budgetOverrides.rent!==undefined?"Manual rent override takes priority.":"Other costs remain citywide."}</p>}
            {neighborhoodName&&!areaEstimate&&!internationalArea&&<p className="text-slate-500">Neighborhood reference: {neighborhoodName}. No verified local adjustment applied; citywide basis remains active.</p>}
            <p>{result.city.country === "US" ? "2026 single wage earner. Household size changes costs only. State and local taxes are approximate." : "Illustrative flat 30% tax assumption for international cities. Local tax law is not modeled."}</p>
            <p>By default, half the surplus goes to savings.<br /> Set your discretionary spending below to change the split.</p></InfoDetails>
          </div>
          {/* Lifestyle tier hero */}
          <div ref={resultsHeroRef} className="scroll-mt-24 flex flex-col items-center gap-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/95 dark:bg-zinc-900/40 p-8 sm:flex-row sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                {result.city.name},{" "}
                {result.city.country === "US"
                  ? result.city.state
                  : COUNTRY_NAMES[result.city.country] ?? result.city.country}
              </h2>
              {(neighborhoodName||effectiveZip)&&<p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">{neighborhoodName||"ZIP area"}{effectiveZip?` · ZIP ${effectiveZip}`:""}</p>}
              <p className="mt-1 font-mono text-sm text-slate-600 dark:text-zinc-400">
                ${fmt(result.income)}/yr gross · {result.household}{" "}
                {result.household === 1 ? "person" : "people"}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-zinc-500">
                Effective tax rate: {bRaw.effectiveRate}% · Take-home: ${fmt(bRaw.netIncome)}/yr
              </p>
            </div>
            <div className="text-center">
              <span
                className="inline-block rounded-full px-5 py-2 text-sm font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: displayB.tierColor + "20",
                  color: displayB.tierColor,
                  border: `1px solid ${displayB.tierColor}50`,
                }}
              >
                {!bRaw.stateCovered ? "Partial estimate" : tierLabels[displayB.lifestyleTier] ?? displayB.lifestyleTier}
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                ${fmt(displayB.totalEssentials)}
              </p>
              <p className="text-xs font-medium text-slate-600 dark:text-zinc-400">monthly living cost</p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-500">Essentials only · before discretionary spending and savings</p>
              {displayB.shortfall > 0 && <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">Monthly shortfall: ${fmt(displayB.shortfall)}</p>}
            </div>
          </div>

          {/* Donut + line items */}
          <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
            <div className="flex items-center justify-center rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-4">
              <DonutChart slices={donutSlices} center={`$${fmt(displayB.monthlyNet)}`} />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5">
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
                Monthly Budget Breakdown
              </h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-zinc-400">Select a category for sources and local examples.</p>
              {Object.keys(budgetOverrides).length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-amber-600 dark:text-amber-400">Custom line amounts applied</span>
                  <button
                    type="button"
                    onClick={() => setBudgetOverrides({})}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Reset overrides
                  </button>
                </div>
              )}
              <div className="mb-4 grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["rent", "Rent / mo"],
                    ["food", "Food / mo"],
                    ["transport", "Transport / mo"],
                    ["healthcare", "Healthcare / mo"],
                    ["utilities", "Utilities / mo"],
                    ["insurance", "Insurance / mo"],
                    ["personal", "Personal / mo"],
                    ["discretionary", "Discretionary / mo"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block text-xs text-slate-500 dark:text-zinc-500">
                    {label} (optional)
                    <input
                      type="number"
                      min={0}
                      step={1}
                      placeholder={key==="rent"&&adjustedRent!=null?String(adjustedRent):"City default"}
                      value={budgetOverrides[key] !== undefined ? budgetOverrides[key] : ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setBudgetOverrides((prev) => {
                          const next = { ...prev };
                          if (v === "") delete next[key];
                          else {
                            const n = Number(v);
                            if (Number.isFinite(n) && n >= 0) next[key] = n;
                          }
                          return next;
                        });
                      }}
                      className="mt-0.5 w-full rounded border border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 px-2 py-1 font-mono text-sm text-slate-900 dark:text-white"
                    />
                  </label>
                ))}
              </div>
              <div className="space-y-1">
                <BudgetRow label={`Rent (${displayB.rentBedrooms})`} amount={displayB.rent} color="#3b82f6" total={displayB.monthlyNet} detail={details?.rent} expanded={expandedRows.has("rent")} onToggle={() => toggleRow("rent")} />
                <BudgetRow label="Food & Groceries" amount={displayB.food} color="#22c55e" total={displayB.monthlyNet} detail={details?.food} expanded={expandedRows.has("food")} onToggle={() => toggleRow("food")} />
                <BudgetRow label="Transportation" amount={displayB.transportation} color="#f97316" total={displayB.monthlyNet} detail={details?.transport} expanded={expandedRows.has("transport")} onToggle={() => toggleRow("transport")} />
                <BudgetRow label="Healthcare" amount={displayB.healthcare} color="#ef4444" total={displayB.monthlyNet} detail={details?.healthcare} expanded={expandedRows.has("healthcare")} onToggle={() => toggleRow("healthcare")} />
                <BudgetRow label="Utilities" amount={displayB.utilities} color="#8b5cf6" total={displayB.monthlyNet} detail={details?.utilities} expanded={expandedRows.has("utilities")} onToggle={() => toggleRow("utilities")} />
                <BudgetRow label="Insurance" amount={displayB.insurance} color="#ec4899" total={displayB.monthlyNet} detail={details?.insurance} expanded={expandedRows.has("insurance")} onToggle={() => toggleRow("insurance")} />
                <BudgetRow label="Personal & Misc" amount={displayB.personal} color="#14b8a6" total={displayB.monthlyNet} detail={details?.personal} expanded={expandedRows.has("personal")} onToggle={() => toggleRow("personal")} />
                <div className="my-3 border-t border-slate-200 dark:border-zinc-800" />
                <BudgetRow label="Discretionary" amount={displayB.discretionary} color="#6b7280" total={displayB.monthlyNet} bold detail={details?.discretionary} expanded={expandedRows.has("discretionary")} onToggle={() => toggleRow("discretionary")} />
                <BudgetRow label="Savings capacity" amount={displayB.savingsCapacity} color="#3b82f6" total={displayB.monthlyNet} muted />
              </div>
            </div>
          </div>

          {/* Tax breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
              Annual Tax Breakdown
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <TaxCard label={result.city.country === "US" ? "Federal" : "Estimated tax"} amount={bRaw.federalTax} />
              {bRaw.stateTax == null ? <p>State tax unavailable</p> : <TaxCard label="State" amount={bRaw.stateTax} />}
              <TaxCard label="Local" amount={bRaw.localTax} />
              <TaxCard label="FICA" amount={bRaw.fica} />
              <TaxCard label={bRaw.stateCovered ? "Total Tax" : "Partial tax"} amount={bRaw.totalTax} highlight />
            </div>
          </div>

          <section className="rounded-xl border p-5 dark:border-zinc-800">
            <h3 className="mb-2 font-semibold">Compare another city at the same salary</h3>
            <select aria-label="Comparison city" value={compareId} onChange={e=>setCompareId(e.target.value)}
              className="w-full rounded-lg border bg-transparent p-2 dark:border-zinc-700">
              <option value="">Choose a city</option>
              {comparisonOptions.map(c=><option key={c.id} value={c.id}>{cityLabel(c)}</option>)}
            </select>
            {other && otherCity && <div className="mt-3 space-y-1 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                {[{name:result.city.name,plan:displayB},{name:otherCity.name,plan:other}].map(({name,plan})=><div key={name+plan.totalEssentials} className="rounded-lg border border-slate-200 p-3 dark:border-zinc-700">
                  <h4 className="font-semibold">{name}</h4>
                  <p className="mt-2 font-mono text-xl font-semibold">${fmt(plan.totalEssentials)}<span className="ml-1 text-xs font-normal">/mo living cost</span></p>
                  <p className="mt-1 text-xs text-slate-500">Rent ${fmt(plan.rent)} + other essentials ${fmt(plan.totalEssentials-plan.rent)}</p>
                  <p className="mt-2 text-xs">Take-home ${fmt(plan.monthlyNet)} · <strong>Left after essentials ${fmt(plan.afterEssentials)}</strong></p>
                </div>)}
              </div>
              <p className="pt-2">Living costs in {otherCity.name} are <strong>${fmt(Math.abs(other.totalEssentials-displayB.totalEssentials))}/mo {other.totalEssentials > displayB.totalEssentials ? "higher" : other.totalEssentials < displayB.totalEssentials ? "lower" : "different"}</strong>.<br /> After tax and essentials, {otherCity.name} leaves <strong>${fmt(Math.abs(other.afterEssentials-displayB.afterEssentials))}/mo {other.afterEssentials > displayB.afterEssentials ? "more" : other.afterEssentials < displayB.afterEssentials ? "less" : "different"}</strong> than your current plan.</p>
              <p className="text-xs text-slate-500">{otherCity.country !== "US" ? "Assumes 30% tax." : !stateCovered(otherCity) ? "State tax unavailable and excluded." : "Estimated taxes."}</p><InfoDetails label="Rent source"><p>{rentSource(otherCity)}</p></InfoDetails>
              <div className="mt-4 rounded-lg border border-slate-200 p-3 dark:border-zinc-700">
                <h4 className="font-semibold">Salary needed for the same monthly leftover (USD)</h4>
                {equivalent ? <><p className="mt-1 text-xl font-mono font-semibold">${fmt(equivalent.salary)}</p>
                  <p>Estimated salary in {otherCity.name} to preserve your current ${fmt(displayB.afterEssentials)}/mo after essentials. At this salary: ${fmt(equivalent.monthlyNet)} take-home, ${fmt(equivalent.essentials)} essentials.</p>
                  <InfoDetails label="How equivalent salary is calculated"><p>Uses the destination’s default expenses and your current plan’s overrides.<br />{selectedCity?.country !== "US" || otherCity.country !== "US" ? "International tax assumes a flat 30%. " : ""}Housing, taxes and benefits are estimates.</p></InfoDetails></> : <p className="text-xs">Unavailable if the current plan has a deficit or either city’s tax estimate is incomplete.</p>}
              </div>
            </div>}
          </section>
          {/* City comparisons */}
          {result.comparisons.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-[var(--card)] p-5">
              <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
                Lowest estimated monthly living costs · {selectedCity?.country==="US" ? "US cities with HUD FY2026 benchmarks" : "same-country estimates"}
              </h3>
              <InfoDetails label="What living cost includes" className="mb-3"><p>Monthly essentials: rent, food, transportation, healthcare, utilities, insurance and personal costs.<br /> Excludes taxes, spending and savings.<br /> Select a city to use your current salary.</p></InfoDetails>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {result.comparisons.map((c) => (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => exploreRankedCity(c.id)}
                    aria-label={`Explore ${c.name} with the same income and household size`}
                    key={c.id}
                    className="rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-blue-400 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-blue-500 dark:hover:bg-zinc-800"
                  >
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{c.name}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
                      {c.country === "US" ? c.state : COUNTRY_NAMES[c.country] ?? c.country}
                    </p>
                    <p className="mt-3 font-mono text-lg font-semibold text-slate-900 dark:text-white">
                      ${fmt(c.totalEssentials)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-500">estimated living cost / month</p>
                    <span
                      className="mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase"
                      style={{
                        backgroundColor: c.tierColor + "20",
                        color: c.tierColor,
                      }}
                    >
                      {tierLabels[c.lifestyleTier] ?? c.lifestyleTier}
                    </span>
                    <span className="mt-3 block text-xs font-medium text-blue-700 dark:text-blue-300">Explore city →</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <footer className="mt-16 border-t border-slate-200 dark:border-zinc-800 pt-8 text-xs text-slate-600 dark:text-zinc-600">
        <p>
          Estimates in USD.<br /> Rents are regional benchmarks or modeled amounts, not current listings.<br /> Costs vary by neighborhood.<br />
          See the <a className="underline" href="https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers">2026 federal assumptions</a> and <a className="underline" href="https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY2026_FMR_Schedule.pdf">HUD FY2026 rent schedule</a>.
        </p>
      </footer>
    </main>
  );
}

/* ── Sub-components ───────────────────────────────────────────── */

function BudgetRow({
  label,
  amount,
  color,
  total,
  bold,
  muted,
  detail,
  expanded,
  onToggle,
}: {
  label: string;
  amount: number;
  color: string;
  total: number;
  bold?: boolean;
  muted?: boolean;
  detail?: CategoryDetail;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  const pct = total > 0 ? (amount / total) * 100 : 0;
  const clickable = !!detail && !!onToggle;
  return (
    <div>
      <button
        type="button"
        onClick={clickable ? onToggle : undefined}
        className={`flex w-full items-center gap-3 rounded-lg px-1 py-1 text-left transition ${clickable ? "cursor-pointer hover:bg-slate-200/80 dark:bg-slate-200 dark:bg-zinc-800/50" : "cursor-default"}`}
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span
          className={`flex-1 text-sm ${muted ? "text-slate-500 dark:text-zinc-500" : bold ? "font-semibold text-slate-900 dark:text-white" : "text-slate-700 dark:text-zinc-300"}`}
        >
          {label}
          {clickable && (
            <span className="ml-1.5 text-[10px] text-slate-600 dark:text-zinc-600">{expanded ? "▾" : "▸"}</span>
          )}
        </span>
        <span className="font-mono text-sm tabular-nums text-slate-600 dark:text-zinc-400">
          {Math.round(pct)}%
        </span>
        <span
          className={`min-w-[7.5rem] shrink-0 text-right font-mono tabular-nums ${bold ? "text-[21px] font-semibold leading-tight text-slate-900 dark:text-white" : "text-sm text-slate-700 dark:text-zinc-300"}`}
        >
          ${fmt(amount)}
        </span>
      </button>

      {expanded && detail && (
        <div className="mb-2 ml-5 mt-1 rounded-xl border border-slate-200 dark:border-zinc-800/60 bg-white/95 dark:bg-zinc-900/60 px-4 py-3">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400"><SentenceText text={detail.description} /></p>
          <div className="mt-3 space-y-1.5">
            {detail.items.map((item, i) => (
              <div key={i} className="flex flex-wrap items-baseline gap-x-2 text-xs">
                {item.href ? <a href={item.href} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline dark:text-blue-300">{item.label} ↗</a> : <span className="text-slate-700 dark:text-zinc-300">{item.label}</span>}
                {item.price && (
                  <span className="font-mono font-medium text-slate-900 dark:text-white">{item.price}</span>
                )}
                {item.note && (
                  <span className="text-slate-500 dark:text-zinc-500">— {item.note}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TaxCard({
  label,
  amount,
  highlight,
}: {
  label: string;
  amount: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-4 ${
        highlight
          ? "border-blue-500/30 bg-blue-500/10"
          : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50"
      }`}
    >
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-500">
        {label}
      </p>
      <p
        className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
          highlight ? "text-blue-300" : "text-slate-900 dark:text-white"
        }`}
      >
        ${fmt(amount)}
      </p>
    </div>
  );
}
