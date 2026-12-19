/**
 * Generates src/lib/car-fuel-economy.generated.ts — per-model combined MPG (or MPGe
 * for EVs) pulled from FuelEconomy.gov's free public API (fueleconomy.gov/feg/ws),
 * no API key required. Replaces the single hand-typed `mpg` guess per model in
 * src/lib/car-data.ts's CARS array with a real per-model figure where a match is found;
 * models with no confident match keep their hand-typed fallback (see car-data.ts).
 *
 * Matching is best-effort: FuelEconomy.gov splits each model into drivetrain/trim
 * variants (e.g. "Civic 4Dr", "CR-V AWD") with no separate "base model" field on the
 * menu endpoints, so we fuzzy-match our CARS[] model name against the variant list and
 * take the first hit's combined MPG. Unmatched models are logged and skipped, not
 * silently guessed.
 *
 * Run: node scripts/generate-car-fuel-economy.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const carDataFile = path.join(root, "src/lib/car-data.ts");
const outFile = path.join(root, "src/lib/car-fuel-economy.generated.ts");

const BASE = "https://www.fueleconomy.gov/ws/rest/vehicle";
const CANDIDATE_YEARS = [2024, 2023, 2022, 2021, 2020];

async function fetchXmlMenu(url) {
  const res = await fetch(url, { headers: { Accept: "application/xml" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const xml = await res.text();
  const items = [...xml.matchAll(/<menuItem><text>(.*?)<\/text><value>(.*?)<\/value><\/menuItem>/g)];
  return items.map(([, text, value]) => ({
    text: text.replace(/&amp;/g, "&"),
    value,
  }));
}

async function fetchVehicleJson(id) {
  const res = await fetch(`${BASE}/${id}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} vehicle/${id}`);
  return res.json();
}

/** Spaced form for word-overlap fallback (hyphens become spaces). */
function normalizeSpaced(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Compact form (hyphens/spaces removed entirely) — avoids "F-150" vs "F150" splitting differently. */
function normalizeCompact(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Ranked candidate variants for our CARS[] model name against FuelEconomy.gov's variant
 * list, best first. Compact-string match is primary (handles inconsistent hyphenation
 * like "F-150" vs "F150"); word overlap is a fallback for names that don't share a
 * clean prefix. Ties broken by shortest variant text (closest to the bare model name).
 */
function rankVariants(carModel, variants) {
  const targetCompact = normalizeCompact(carModel);
  // Single/double-char words ("c" from "C-Class", "gt") produce spurious overlap hits.
  const targetWords = normalizeSpaced(carModel).split(" ").filter((w) => w.length > 2);
  const scored = variants.map((v) => {
    const vCompact = normalizeCompact(v.text);
    let score = 0;
    if (vCompact === targetCompact) score = 100;
    else if (vCompact.startsWith(targetCompact)) score = 60;
    else if (targetCompact.startsWith(vCompact) && vCompact.length >= 3) score = 55;
    else if (targetWords.length > 0) {
      const vWords = new Set(normalizeSpaced(v.text).split(" ").filter(Boolean));
      score = targetWords.filter((w) => vWords.has(w)).length * 10;
    }
    return { v, score };
  });
  // Require at least a two-word overlap (or a compact prefix/exact hit) — a single
  // shared word is too weak a signal and produces false positives (e.g. "C-Class"
  // matching "AMG GT C Coupe" on the lone token "c").
  return scored
    .filter((s) => s.score >= 20)
    .sort((a, b) => b.score - a.score || a.v.text.length - b.v.text.length)
    .map((s) => s.v);
}

/**
 * Whether a FuelEconomy.gov vehicle record's powertrain matches our CARS[] fuel tag.
 * "gas" only rejects full-electric matches — mild-hybrid trims (e.g. Ram eTorque) are
 * tagged "Hybrid" by EPA but sold/priced as conventional, so requiring non-hybrid for
 * "gas" over-rejects and can cascade down to an unrepresentative halo trim instead.
 */
function fuelCompatible(carFuel, detail) {
  const isElectric = detail.fuelType1 === "Electricity";
  const isHybridish = /hybrid/i.test(detail.atvType || "");
  if (carFuel === "electric") return isElectric;
  if (carFuel === "hybrid") return !isElectric && isHybridish;
  return !isElectric;
}

/** Extract {id, make, model, yearMax} from the CARS[] literal in car-data.ts. */
function extractCars(source) {
  const lines = source.split("\n");
  const entryRe =
    /id:\s*"([^"]+)".*?make:\s*"([^"]+)".*?model:\s*"([^"]+)".*?fuel:\s*"([^"]+)".*?years:\s*\[\s*\d+\s*,\s*(\d+)\s*\]/;
  const cars = [];
  for (const line of lines) {
    const m = line.match(entryRe);
    if (m) {
      cars.push({ id: m[1], make: m[2], model: m[3], fuel: m[4], yearMax: Number(m[5]) });
    }
  }
  return cars;
}

const modelMenuCache = new Map();
async function getModelMenu(year, make) {
  const key = `${year}:${make}`;
  if (modelMenuCache.has(key)) return modelMenuCache.get(key);
  const items = await fetchXmlMenu(
    `${BASE}/menu/model?year=${year}&make=${encodeURIComponent(make)}`,
  );
  modelMenuCache.set(key, items);
  return items;
}

async function lookupMpg(car) {
  for (const year of CANDIDATE_YEARS) {
    if (year > car.yearMax + 1) continue;
    let variants;
    try {
      variants = await getModelMenu(year, car.make);
    } catch {
      continue;
    }
    if (variants.length === 0) continue;
    const candidates = rankVariants(car.model, variants).slice(0, 5);
    for (const candidate of candidates) {
      let options;
      try {
        options = await fetchXmlMenu(
          `${BASE}/menu/options?year=${year}&make=${encodeURIComponent(car.make)}&model=${encodeURIComponent(candidate.value)}`,
        );
      } catch {
        continue;
      }
      if (options.length === 0) continue;
      try {
        const detail = await fetchVehicleJson(options[0].value);
        if (!fuelCompatible(car.fuel, detail)) continue;
        const mpg = Number(detail.comb08);
        if (Number.isFinite(mpg) && mpg > 0) {
          return { mpg, year, matchedModel: candidate.text };
        }
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function main() {
  const source = fs.readFileSync(carDataFile, "utf-8");
  const cars = extractCars(source);
  console.error(`Found ${cars.length} models in car-data.ts`);

  const results = {};
  const skipped = [];
  let i = 0;
  for (const car of cars) {
    i++;
    process.stderr.write(`[${i}/${cars.length}] ${car.make} ${car.model}... `);
    try {
      const hit = await lookupMpg(car);
      if (hit) {
        results[car.id] = hit.mpg;
        console.error(`${hit.mpg} (matched "${hit.matchedModel}", ${hit.year})`);
      } else {
        skipped.push(car);
        console.error("no match — kept hand-typed fallback");
      }
    } catch (err) {
      skipped.push(car);
      console.error(`error: ${err.message}`);
    }
  }

  const entries = Object.entries(results)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, mpg]) => `  "${id}": ${mpg},`)
    .join("\n");

  const body = `/**
 * Generated by scripts/generate-car-fuel-economy.mjs — do not edit by hand.
 * Source: FuelEconomy.gov public API (https://www.fueleconomy.gov/feg/ws), free, no key.
 *
 * Per-model combined MPG (or MPGe for EVs, same field on their API). Best-effort
 * fuzzy match against FuelEconomy.gov's model/trim variants — see the generator
 * script for matching logic. Models below are only the ones a confident match was
 * found for (${Object.keys(results).length}/${cars.length}); the rest keep their
 * hand-typed fallback in car-data.ts's CARS array.
 *
 * Regenerate: node scripts/generate-car-fuel-economy.mjs
 */

export const CAR_FUEL_ECONOMY: Record<string, number> = {
${entries}
};
`;

  fs.writeFileSync(outFile, body, "utf-8");
  console.error(
    `\nWrote ${outFile} (${Object.keys(results).length}/${cars.length} models matched, ${skipped.length} skipped).`,
  );
  if (skipped.length > 0) {
    console.error("Skipped (no confident match):", skipped.map((c) => `${c.make} ${c.model}`).join(", "));
  }
}

main();
