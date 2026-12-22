"use client";

import { InfoDetails } from "@/components/InfoDetails";

import { SentenceText } from "@/components/SentenceText";

import { useState, type CSSProperties } from "react";
import {
  FEATURED_CITIES,
  FEATURED_CITY_SOURCES,
  FEATURED_GROCERY_BASKET,
  FEATURED_MONTH_ASSUMPTIONS,
  featuredRentComparison,
  type FeaturedCity,
} from "@/lib/lifestyle-featured-cities";
import styles from "./LifestyleCityIntro.module.css";

const dollar = (v: number, cents = false) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });

const palette: Record<FeaturedCity["visual"], { panel: string; art: string; bar: string; caption: string; landmark: string }> = {
  tokyo: {
    panel: "from-rose-50 via-rose-100/70 to-amber-50 dark:from-rose-950/40 dark:via-rose-950/20 dark:to-zinc-900",
    art: "text-rose-700 dark:text-rose-400",
    bar: "bg-rose-500",
    caption: "text-rose-800 dark:text-rose-300",
    landmark: "Tokyo Tower",
  },
  paris: {
    panel: "from-violet-50 via-violet-100/70 to-indigo-50 dark:from-violet-950/40 dark:via-violet-950/20 dark:to-zinc-900",
    art: "text-violet-700 dark:text-violet-400",
    bar: "bg-violet-500",
    caption: "text-violet-800 dark:text-violet-300",
    landmark: "Eiffel Tower",
  },
  sf: {
    panel: "from-amber-50 via-orange-100/70 to-rose-50 dark:from-amber-950/40 dark:via-orange-950/20 dark:to-zinc-900",
    art: "text-orange-700 dark:text-orange-400",
    bar: "bg-orange-500",
    caption: "text-orange-800 dark:text-orange-300",
    landmark: "Golden Gate Bridge",
  },
};

const METRICS = [
  { key: "monthlyExample", label: "Example month", description: "Illustrative monthly subtotal", units: "USD / month", suffix: "/ mo", cents: false },
  { key: "rent", label: "Rent", description: "1-bedroom outside city centre", units: "USD / month", suffix: "/ mo", cents: false },
  { key: "meal", label: "Dining", description: "Inexpensive restaurant meal", units: "USD / meal", suffix: "/ meal", cents: true },
  { key: "groceries", label: "Groceries", description: "Seven-item grocery basket", units: "USD / basket", suffix: "/ basket", cents: true },
  { key: "beer", label: "Beer", description: "Domestic draft beer at a bar or restaurant (one serving)", units: "USD / beer", suffix: "/ beer", cents: true },
] as const;
type Metric = (typeof METRICS)[number]["key"];

/** Decorative city landmark art, hand-drawn SVG; no image or network dependencies. */
function CityLineArt({ city }: { city: FeaturedCity["visual"] }) {
  return (
    <svg viewBox="0 0 320 146" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="absolute bottom-0 left-0 h-full w-full overflow-visible">
      <g className={styles.sun}>
        <circle cx={city === "sf" ? 242 : 236} cy="42" r="30" fill="currentColor" opacity=".12" />
        <circle cx={city === "sf" ? 242 : 236} cy="42" r="38" fill="currentColor" opacity=".055" />
      </g>
      <g fill="currentColor" fillOpacity=".085" stroke="currentColor" strokeOpacity=".3" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" className={styles.skyline}>
        {city === "tokyo" && <>
          <path d="M0 138L63 64l29 25 28-15 54 64z" stroke="none" />
          <path d="M42 89l21-25 16 14-8 2-8-6-10 12z" fill="#ffffff" fillOpacity=".65" stroke="none" />
          <path d="M3 137V99h23V79h25v58M53 137V113h20v24M74 137V85h29v52M107 137V110h19v27M190 137V98h25v39M218 137V77h26v60M248 137V106h17v31M268 137V88h31v49M302 137V116h18v21z" />
          <path d="M12 106h7m-7 8h7m-7 8h7m22-37h7m-7 7h7m35 1h11m-11 10h11m-11 9h11m136-25h8m-8 10h8m-8 11h8m-8 10h8m29-24h9m-9 9h9m-9 9h9" fill="none" />
          <path d="M1 137h318" fill="none" />
        </>}
        {city === "paris" && <>
          <path d="M0 137V108l11-8 12 8v29m0 0v-27l13-11 13 11v27m3 0v-31l9-8 9 8v31m2 0v-43l16-12 16 12v43m4 0v-24l10-8 10 8v24m65 0v-38l16-14 16 14v38m4 0v-27l11-10 11 10v27m3 0v-38l14-12 14 12v38m4 0v-28l10-8 10 8v28m4 0v-23l13-9 13 9v23z" />
          <path d="M12 114v7m22-11v10m24-11v8m27-20v8m0 7v8m29-1v8m94-26v8m0 8v8m26-9v7m25-18v8m0 8v7m27-9v7m25-12v7" fill="none" />
          <path d="M3 137h314" fill="none" />
        </>}
        {city === "sf" && <>
          <path d="M0 101q35-14 73 2l41 35H0zM320 88q-47-2-72 20l-44 30h116z" />
          <path d="M8 108V94h13v14m3-1V88h17v16m3-2V94h16v10m217-3V83h19v12m3-1V76h19v17" />
          <path d="M0 144q32-8 64 0t64 0t64 0t64 0t64 0M0 136q24-6 48 0t48 0t48 0t48 0t48 0t48 0" fill="none" />
        </>}
      </g>
      <g className={styles.landmark} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        {city === "tokyo" && <>
          <path d="M128 137L158 31h4l30 106M160 8v23m-7 19h14m-21 23h28m-34 22h40m-46 20h52m-58 22h64" />
          <path d="M150 61l20 12-27 22 40 20-50 22m34-76-16 12 27 22-40 20 50 22M147 73h26v9h-26zM138 103h44v8h-44z" strokeWidth="1.4" />
          <path d="M146 73h28v9h-28zM138 103h44v8h-44z" fill="currentColor" fillOpacity=".2" strokeWidth="1.4"/>
          <path d="M128 137L158 31h4l30 106z" fill="currentColor" fillOpacity=".06" stroke="none" />
        </>}
        {city === "paris" && <>
          <path d="M117 137q24-32 38-94l4-24h2l4 24q14 62 38 94M139 137q21-39 42 0M160 7v12M151 39h18m-23 17h28m-35 25h42m-51 26h60m-73 30h86" />
          <path d="M150 56l29 25-44 26 61 30m-26-81-29 25 44 26-61 30M151 44l17-5m-15-7 13 5m-5-16 1 7" strokeWidth="1.3" />
          <path d="M136 102h48v7h-48zM143 77h34v6h-34z" fill="currentColor" fillOpacity=".16" strokeWidth="1.2" />
          <path d="M117 137q24-32 38-94l4-24h2l4 24q14 62 38 94h-22q-21-39-42 0z" fill="currentColor" fillOpacity=".05" stroke="none" />
        </>}
        {city === "sf" && <>
          <path d="M3 106h314M63 136V35h13v101m165 0V35h13v101M63 45h13m-13 18h13m-13 19h13m165-37h13m-13 18h13m-13 19h13" strokeWidth="3.5" />
          <path d="M3 106q22-37 66-66 92 116 178 0 46 28 70 66" strokeWidth="2.8" />
          <path d="M23 81v25m21-45v45m46-45v45m18-26v26m18-12v12m18-5v5m18-2v2m18-6v6m18-12v12m18-26v26m17-45v45m30-45v45m19-31v31m18-12v12" strokeWidth="1.4" />
          <path d="M3 110h314M58 137h23m155 0h23" strokeWidth="2.7" />
        </>}
      </g>
    </svg>
  );
}

export default function LifestyleCityIntro({ onCitySelect }: { onCitySelect: (cityId: string) => void }) {
  const [metric, setMetric] = useState<Metric>("monthlyExample");
  const { highest, lowest, gap, ratio } = featuredRentComparison();
  const selectedMetric = METRICS.find(m => m.key === metric)!;
  const maxMetric = Math.max(...FEATURED_CITIES.map(city => city[metric]));
  const metricAmount = (city: FeaturedCity) => dollar(city[metric], selectedMetric.cents);
  return (
    <section aria-labelledby="featured-city-heading" className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/50 sm:p-6">
      <div className={`${styles.header} flex flex-wrap items-end justify-between gap-4`}>
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-blue-700 dark:text-blue-400">Around the world</p>
          <h2 id="featured-city-heading" className="mt-1 text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
            Three world cities. Very different costs.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
            A one-bedroom outside downtown costs about <strong className="text-slate-900 dark:text-white">{ratio.toFixed(1)}×</strong> as much in {highest.name} as in {lowest.name}.
          </p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 dark:border-blue-900/70 dark:bg-blue-950/30">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-800 dark:text-blue-300">Monthly rent difference</p>
          <p className="mt-0.5 text-xl font-bold tabular-nums tracking-tight text-blue-800 dark:text-blue-200">{dollar(gap)}</p>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400">San Francisco vs. Tokyo</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <fieldset className="min-w-0">
          <legend className="sr-only">Compare an expense category</legend>
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1.5 dark:bg-zinc-800/60">
            {METRICS.map(m => (
              <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)} className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${metric === m.key ? "bg-white text-blue-800 shadow-sm dark:bg-zinc-700 dark:text-blue-200" : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"}`}>
                {m.label}
              </button>
            ))}
          </div>
        </fieldset>
        <span className="text-xs text-slate-500 dark:text-zinc-400">Snapshot · {FEATURED_CITY_SOURCES.checked}</span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {FEATURED_CITIES.map((city, i) => {
          const color = palette[city.visual];
          const stagger = { "--stagger": `${i * 125}ms` } as CSSProperties;
          return (
            <article key={city.id} style={stagger} className={`${styles.card} flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900/80`}>
              <div className={`${styles.artPanel} relative h-32 overflow-hidden bg-gradient-to-br sm:h-36 ${color.panel} ${color.art}`}>
                <CityLineArt city={city.visual}/>
                <span className={`absolute left-3 top-3 rounded-full bg-white/75 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider dark:bg-zinc-900/70 ${color.caption}`}>
                  {color.landmark}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">{city.name}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">{city.country}</p>
                <p className="mt-4 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{metricAmount(city)}<span className="ml-1 text-xs font-normal text-slate-500 dark:text-zinc-400">{selectedMetric.suffix}</span></p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{selectedMetric.description}</p>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-700" aria-hidden="true">
                  <div style={{ width: `${city[metric] / maxMetric * 100}%` }} className={`${styles.bar} h-full rounded-full ${color.bar}`}/>
                </div>
                <dl className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-zinc-700">
                  {METRICS.filter(m => m.key !== metric).map(m => (
                    <div key={m.key} className="flex items-center justify-between gap-2">
                      <dt className="text-slate-600 dark:text-zinc-400">{m.key === "rent" ? "1-bedroom rent" : m.description}</dt>
                      <dd className="font-semibold tabular-nums text-slate-900 dark:text-white">{dollar(city[m.key], m.cents)}</dd>
                    </div>
                  ))}
                </dl>
                <InfoDetails label="Local context" className="mb-3 mt-2 flex-1"><p><SentenceText text={city.detail} /></p></InfoDetails>
                <button type="button" onClick={() => onCitySelect(city.id)} className="rounded-lg border border-slate-300 bg-slate-50/60 px-3 py-2 text-sm font-medium text-blue-700 transition hover:border-blue-400 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-blue-300 dark:hover:border-blue-500 dark:hover:bg-zinc-800">
                  Explore {city.name} <span aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-zinc-400" aria-live="polite">
        Comparing: {selectedMetric.description} · {selectedMetric.units}. Bars are relative to the highest amount shown.
      </p>
      <InfoDetails label="Sources & example-month assumptions" className="mt-1"><p>
        All amounts are in USD.<br /> Grocery basket: {FEATURED_GROCERY_BASKET} (pound-based data converted to metric quantities).<br />
        The example month adds 1BR rent outside the centre, basic utilities for an 85 m² apartment, phone, internet, one monthly public transport pass, {FEATURED_MONTH_ASSUMPTIONS.groceryBaskets} grocery baskets and {FEATURED_MONTH_ASSUMPTIONS.inexpensiveMeals} inexpensive meals.<br />
        Beer is a separate comparison (Numbeo’s restaurant draft-beer price, approximately one pint) and is not included in the example month.<br />
        It is an illustration for one person, not a complete or typical budget; other food, healthcare, taxes, insurance and discretionary costs are not included.
      </p>
      <p>
        Source: Numbeo city price tables (latest reported data: {FEATURED_CITIES.map((city, i) => (<span key={city.id}>{i > 0 && "; "}<a href={city.source} className="underline" target="_blank" rel="noreferrer">{city.name}</a> {city.updated}</span>))}).<br /> See <a href={FEATURED_CITY_SOURCES.rents} className="underline" target="_blank" rel="noreferrer">comparable rents</a> and <a href={FEATURED_CITY_SOURCES.methodology} className="underline" target="_blank" rel="noreferrer">data methodology</a>.<br />
        Contributor-based price estimates and exchange rates change; these are dated examples, not live quotes or the calculator&apos;s separate citywide budget assumptions.
      </p></InfoDetails>
    </section>
  );
}
