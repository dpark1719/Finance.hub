import { unstable_cache } from "next/cache";
import { fetchFredSeries, FRED_SERIES, getFredApiKey } from "@/lib/fred";
import { NextResponse } from "next/server";

type HistoryPoint = { date: string; rate: number };
/** A point where the series value actually changed — the closest thing to a real
 * "decision" marker we can derive without a hand-maintained FOMC/BOJ/BOK calendar
 * (which would go stale). For daily series this is effectively the announcement date. */
type DecisionEvent = { date: string; from: number; to: number };

type BondYieldSeries = {
  tenor: string;
  seriesId: string;
  current: number | null;
  history: HistoryPoint[];
};

type PolicyRate = {
  name: string;
  current: number;
  previous: number;
  lastChange: string;
  history: HistoryPoint[];
  events: DecisionEvent[];
  isLive: boolean;
  isProxy: boolean;
};

type CountryRates = {
  id: "us" | "japan" | "korea";
  country: string;
  flag: string;
  policyRate: PolicyRate;
  bondYields: BondYieldSeries[];
  bondYieldsNote: string | null;
};

/**
 * Static fallback — used whenever FRED_API_KEY isn't set or a FRED call fails.
 * Rates change infrequently, so a stale static table degrades gracefully rather than
 * erroring the whole route when live data is unavailable for part of it.
 */
const STATIC_POLICY: Record<CountryRates["id"], Omit<PolicyRate, "events" | "isLive" | "isProxy">> = {
  us: {
    name: "US Federal Funds Rate",
    current: 4.5,
    previous: 4.75,
    lastChange: "2025-12-18",
    history: [
      { date: "2024-01", rate: 5.5 },
      { date: "2024-06", rate: 5.5 },
      { date: "2024-09", rate: 5.25 },
      { date: "2024-12", rate: 4.75 },
      { date: "2025-03", rate: 4.75 },
      { date: "2025-06", rate: 4.75 },
      { date: "2025-09", rate: 4.5 },
      { date: "2025-12", rate: 4.5 },
      { date: "2026-03", rate: 4.5 },
    ],
  },
  japan: {
    name: "BOJ Policy Rate",
    current: 0.5,
    previous: 0.25,
    lastChange: "2025-01-24",
    history: [
      { date: "2024-01", rate: -0.1 },
      { date: "2024-03", rate: 0 },
      { date: "2024-07", rate: 0.1 },
      { date: "2024-10", rate: 0.25 },
      { date: "2025-01", rate: 0.5 },
      { date: "2025-06", rate: 0.5 },
      { date: "2026-01", rate: 0.5 },
      { date: "2026-03", rate: 0.5 },
    ],
  },
  korea: {
    name: "BOK Base Rate",
    current: 2.75,
    previous: 3.0,
    lastChange: "2025-02-27",
    history: [
      { date: "2024-01", rate: 3.5 },
      { date: "2024-06", rate: 3.5 },
      { date: "2024-10", rate: 3.25 },
      { date: "2025-02", rate: 3.0 },
      { date: "2025-06", rate: 2.75 },
      { date: "2025-10", rate: 2.75 },
      { date: "2026-01", rate: 2.75 },
      { date: "2026-03", rate: 2.75 },
    ],
  },
};

const COUNTRY_META: Record<CountryRates["id"], { country: string; flag: string }> = {
  us: { country: "United States", flag: "🇺🇸" },
  japan: { country: "Japan", flag: "🇯🇵" },
  korea: { country: "South Korea", flag: "🇰🇷" },
};

/** US 2Y/5Y/10Y — the most commonly quoted/liquid points on the curve, not a claim
 * about literal auction sales volume (which FRED doesn't carry). */
const US_BOND_TENORS: { tenor: string; seriesId: string }[] = [
  { tenor: "2Y", seriesId: FRED_SERIES.treasury2y },
  { tenor: "5Y", seriesId: FRED_SERIES.treasury5y },
  { tenor: "10Y", seriesId: FRED_SERIES.treasury10y },
];

const JP_KR_BOND_NOTE =
  "FRED only carries a free 10-year government bond yield for Japan and Korea (OECD data, monthly) — no shorter-maturity JGB/KTB series like the US curve has.";

function toHistory(observations: { date: string; value: number }[], isDaily: boolean): HistoryPoint[] {
  const asc = [...observations].reverse();
  const sampled = isDaily ? asc.filter((_, i) => i % 21 === 0 || i === asc.length - 1) : asc;
  return sampled.map((o) => ({ date: o.date.slice(0, 7), rate: o.value }));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Every point where the series' value changed at 2-decimal display precision —
 * used as decision markers on the policy-rate chart. Rounds before comparing so
 * sub-cent noise (e.g. 0.478 -> 0.481, both "0.48%") doesn't register as a fake
 * "0.48% -> 0.48%" event. */
function deriveEvents(observations: { date: string; value: number }[]): DecisionEvent[] {
  const asc = [...observations].reverse();
  const events: DecisionEvent[] = [];
  let prev: number | null = null;
  for (const o of asc) {
    const v = round2(o.value);
    if (prev != null && v !== prev) {
      events.push({ date: o.date, from: prev, to: v });
    }
    prev = v;
  }
  return events;
}

/** Dates a series' value changed, oldest-first. */
function deriveEventDates(observations: { date: string; value: number }[]): string[] {
  return deriveEvents(observations).map((e) => e.date);
}

/** Builds events on real decision dates but with `from`/`to` values read off a
 * different (display) series — e.g. so US event markers show the DFF value that
 * was actually on the chart, even though the dates come from DFEDTARU. */
function eventsFromDecisionDates(
  displayObs: { date: string; value: number }[],
  decisionDates: string[],
): DecisionEvent[] {
  const asc = [...displayObs].reverse();
  const events: DecisionEvent[] = [];
  for (const d of decisionDates) {
    const idx = asc.findIndex((o) => o.date >= d);
    if (idx <= 0) continue;
    const from = round2(asc[idx - 1].value);
    const to = round2(asc[idx].value);
    if (from === to) continue;
    events.push({ date: d, from, to });
  }
  return events;
}

async function buildPolicyRate(
  id: CountryRates["id"],
  seriesId: string,
  isProxy: boolean,
): Promise<PolicyRate> {
  const fallback = STATIC_POLICY[id];
  try {
    const obs = await fetchFredSeries(seriesId, { limit: 1500, sortOrder: "desc" });
    if (obs.length === 0) return { ...fallback, events: [], isLive: false, isProxy };
    const current = obs[0].value;
    const changePoint = obs.find((o) => o.value !== current);
    const previous = changePoint?.value ?? fallback.previous;
    const lastChange = changePoint ? obs[obs.indexOf(changePoint)-1].date : "Unknown";
    const isDaily = obs.length > 1 && Date.parse(obs[0].date)-Date.parse(obs[1].date)<7*86400000;

    // DFF is the effective/market overnight rate — it drifts a few bp most days,
    // which would make nearly every day look like a "decision." For the US, derive
    // event dates from the target-range series (only moves on real FOMC decisions)
    // and just read the displayed from/to values off DFF at those dates.
    let events: DecisionEvent[];
    if (id === "us") {
      try {
        const targetObs = await fetchFredSeries(FRED_SERIES.fedFundsTargetUpper, {
          limit: 1500,
          sortOrder: "desc",
        });
        events = eventsFromDecisionDates(obs, deriveEventDates(targetObs));
      } catch {
        events = deriveEvents(obs);
      }
    } else {
      events = deriveEvents(obs);
    }

    return {
      name: fallback.name,
      current,
      previous,
      lastChange,
      history: toHistory(obs, isDaily),
      events: events.slice(-24),
      isLive: true,
      isProxy,
    };
  } catch {
    return { ...fallback, events: [], isLive: false, isProxy };
  }
}

async function buildBondYield(tenor: string, seriesId: string): Promise<BondYieldSeries> {
  try {
    const obs = await fetchFredSeries(seriesId, { limit: 1500, sortOrder: "desc" });
    if (obs.length === 0) return { tenor, seriesId, current: null, history: [] };
    const isDaily = obs.length > 1 && Date.parse(obs[0].date)-Date.parse(obs[1].date)<7*86400000;
    return { tenor, seriesId, current: obs[0].value, history: toHistory(obs, isDaily) };
  } catch {
    return { tenor, seriesId, current: null, history: [] };
  }
}

async function buildCountry(id: CountryRates["id"]): Promise<CountryRates> {
  const meta = COUNTRY_META[id];
  if (id === "us") {
    const [policyRate, ...bondYields] = await Promise.all([
      buildPolicyRate("us", FRED_SERIES.fedFunds, false),
      ...US_BOND_TENORS.map((t) => buildBondYield(t.tenor, t.seriesId)),
    ]);
    return { id, ...meta, policyRate, bondYields, bondYieldsNote: null };
  }
  const policySeriesId = id === "japan" ? FRED_SERIES.bojInterbankProxy : FRED_SERIES.bokInterbankProxy;
  const bondSeriesId = id === "japan" ? FRED_SERIES.japan10y : FRED_SERIES.korea10y;
  const [policyRate, bond10y] = await Promise.all([
    buildPolicyRate(id, policySeriesId, true),
    buildBondYield("10Y", bondSeriesId),
  ]);
  return { id, ...meta, policyRate, bondYields: [bond10y], bondYieldsNote: JP_KR_BOND_NOTE };
}

async function buildRatesPayload(): Promise<{ countries: CountryRates[]; live: boolean }> {
  const apiKey = getFredApiKey();
  if (!apiKey) {
    const countries: CountryRates[] = (["us", "japan", "korea"] as const).map((id) => ({
      id,
      ...COUNTRY_META[id],
      policyRate: { ...STATIC_POLICY[id], events: [], isLive: false, isProxy: id !== "us" },
      bondYields: [],
      bondYieldsNote: id === "us" ? null : JP_KR_BOND_NOTE,
    }));
    return { countries, live: false };
  }
  const countries = await Promise.all((["us", "japan", "korea"] as const).map(buildCountry));
  return { countries, live: countries.every(c=>c.policyRate.isLive) };
}

const getCachedRates = unstable_cache(buildRatesPayload, ["rates-v3-fred"], {
  revalidate: 86400,
});

export async function GET() {
  const data = await getCachedRates();
  return NextResponse.json(data);
}
