/**
 * Deep links to live **search results** on dealer marketplaces and peer sites.
 * Single marketplace per row (deterministic pick) + filters (year, fuel, body, price band).
 */

import type { CarType, FuelType } from "./car-data";
import { canonicalVehicle, type ListingSearchParams } from "./car-search";

export type MarketplaceId = "autotrader" | "carscom" | "cargurus";

export type MarketplaceLink = {
  id: MarketplaceId;
  label: string;
  href: string;
  note?: string;
};

export type MarketplaceSearchOpts = {
  make: string;
  model: string;
  /** Year band this card covers — set both equal for a single-year row */
  yearMin: number;
  yearMax: number;
  zip: string;
  /** Tier / budget ceiling (upper bound for price filter) */
  maxPrice: number;
  rowIsUsed: boolean;
  fuel: FuelType;
  /** First type on the model — used for body-style filters */
  primaryBodyType: CarType;
  /** Estimated price range for this card — drives min/max price search */
  estimatedPriceMin: number;
  estimatedPriceMax: number;
};

function hashToUint(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable per vehicle+year-band: which dealer site gets the deep link for this row. */
export function pickMarketplaceForListing(carId: string, yearMin: number): MarketplaceId {
  // Prefer the structured model search rather than routing to sites whose names and IDs may not match.
  void carId; void yearMin;
  return "carscom";
}

/** Stable per vehicle+year-band: one peer marketplace link per row. */
export function pickPeerMarketplace(carId: string, yearMin: number): "craigslist" | "facebook" {
  return hashToUint(`peer:${carId}:${yearMin}`) % 2 === 0 ? "craigslist" : "facebook";
}

export function slugPart(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

// Cars.com uses underscores INSIDE make/model names, and only a single
// hyphen BETWEEN the make and model (e.g. mercedes_benz-c_class).
// See its actual model checkboxes and canonical shopping pages.
function carsComToken(s: string): string {
  return slugPart(s.replace(/\+/g, " plus")).replace(/-/g, "_");
}

function appendCarsComVehicle(p: URLSearchParams, make: string, model: string) {
  const makeId = carsComToken(make);
  let modelId = carsComToken(model);
  // Tolerate an already-entered make in the model box.
  if (modelId.startsWith(makeId + "_")) modelId = modelId.slice(makeId.length + 1);
  const aliases: Record<string, {model: string; body?: string}> = {
    "honda-crv": {model: "cr_v"},
    "honda-hrv": {model: "hr_v"},
    "ford-f150": {model: "f_150"},
    "honda-civic_hatchback": {model: "civic", body: "hatchback"},
    "honda-civic_sedan": {model: "civic", body: "sedan"},
    "mazda-mazda3_hatchback": {model: "mazda3", body: "hatchback"},
    "mazda-mazda3_sedan": {model: "mazda3", body: "sedan"},
    "mazda-mazda_3": {model: "mazda3"},
    "subaru-impreza_hatchback": {model: "impreza", body: "hatchback"},
  };
  const alias = aliases[makeId + "-" + modelId];
  // Some catalog labels are vehicle families, not individual Cars.com models.
  // Select the provider's relevant variants rather than sending an invalid model.
  // These identifiers are taken from the public BMW and Lexus model filters.
  const families: Record<string, string[]> = {
    "bmw-3_series": ["320","328","328_gran_turismo","330","330e","335","m340"],
    "bmw-5_series": ["525","528","530","530e","535","535_gran_turismo","540","550_gran_turismo","m550"],
    "lexus-es": ["es_300","es_300h","es_330","es_350"],
    "lexus-is": ["is_250","is_300","is_350","is_f"],
    "lexus-rx": ["rx_300","rx_330","rx_350","rx_350h","rx_350l","rx_450h","rx_450h_plus","rx_500h"],
    "lexus-nx": ["nx_200t","nx_300","nx_300h","nx_350","nx_350h","nx_450h_plus"],
  };
  p.append("makes[]", makeId);
  for (const id of families[makeId + "-" + modelId] ?? [alias?.model ?? modelId]) {
    p.append("models[]", makeId + "-" + id);
  }
  if (alias?.body) p.append("body_style_slugs[]", alias.body);
}


// Cars.com search parameters: preserve the actual user-selected bounds, not a
// widened price estimate. Site-side support and canonical model slugs may vary.
export function buildExactCarsComSearchLink(q: ListingSearchParams): MarketplaceLink {
  const p = new URLSearchParams({
    stock_type: q.condition, zip: q.zip, maximum_distance: String(q.radiusMiles),
    year_min: String(q.yearMin), year_max: String(q.yearMax),
    price_min: String(q.priceMin), price_max: String(q.priceMax),
    mileage_max: String(q.maxMiles),
  });
  appendCarsComVehicle(p,q.make,q.model);
  if(q.fuel==="hybrid" || q.fuel==="electric") p.append("fuel_slugs[]", q.fuel);
  if(q.maxMiles>=500000) p.delete("mileage_max");
  return {id:"carscom",label:"Cars.com",href:"https://www.cars.com/shopping/results/?"+p.toString()};
}

/** Model paths verified from public CarGurus model and manufacturer pages.
 * No invented entity IDs or silent substitution for unmapped models.
 */
const CG_MODELS: Record<string, [string,string]> = {
  "honda-crv":["m6","d589"],"honda-civic":["m6","d586"],"honda-accord":["m6","d585"],
  "toyota-rav4":["m7","d306"],"toyota-camry":["m7","d292"],"toyota-corolla":["m7","d295"],
  "tesla-model3":["m112","d2475"],"tesla-modely":["m112","d3044"],
  "ford-f150":["m2","d337"],"bmw-3series":["m3","d1512"],
  "lexus-es":["m37","d2720"],"lexus-rx":["m37","d2647"],
};
const compact=(s:string)=>slugPart(s).replace(/-/g,"");
function externalModelName(make:string,model:string) {
  const m=slugPart(model), brand=slugPart(make);
  return m.startsWith(brand+"-")?m.slice(brand.length+1):m;
}
export function buildExactAutotraderLink(q:ListingSearchParams):MarketplaceLink{
  const model=externalModelName(q.make,q.model);
  const modelAliases:Record<string,string>={"honda-crv":"cr-v","honda-hrv":"hr-v","ford-f150":"f-150","tesla-model3":"model-3","tesla-modely":"model-y","mazda-mazda3-sedan":"mazda3","mazda-mazda3-hatchback":"mazda3"};
  const make=slugPart(q.make);
  const p=new URLSearchParams({zip:q.zip,searchRadius:String(q.radiusMiles),startYear:String(q.yearMin),endYear:String(q.yearMax),minPrice:String(q.priceMin),maxPrice:String(q.priceMax)});
  if(q.maxMiles<500000)p.set("maxMileage",String(q.maxMiles));
  const fuel=q.fuel==="hybrid"?"HYB":q.fuel==="electric"?"ELE":null;
  if(fuel)p.set("fuelTypeGroup",fuel);
  return {id:"autotrader",label:"Autotrader",href:`https://www.autotrader.com/cars-for-sale/${q.condition==="used"?"used-cars":"new-cars"}/${make}/${modelAliases[make+"-"+model]??model}?${p.toString()}`,note:q.fuel==="gas"?"Check gasoline filter on site.":undefined};
}
export function buildExactCarGurusLink(q:ListingSearchParams):MarketplaceLink{
  const p=new URLSearchParams({srpVariation:"DEFAULT_SEARCH",zip:q.zip,sortType:"BEST_MATCH",sortDirection:"ASC",distance:String(q.radiusMiles),startYear:String(q.yearMin),endYear:String(q.yearMax),minPrice:String(q.priceMin),maxPrice:String(q.priceMax),isDeliveryEnabled:"false"});
  if(q.maxMiles<500000)p.set("maxMileage",String(q.maxMiles));
  const variant=compact(q.make)==="lexus" && /^(es300h|es350)$/.test(compact(externalModelName(q.make,q.model)));
  const ids=CG_MODELS[variant?"lexus-es":compact(q.make)+"-"+compact(externalModelName(q.make,q.model))];
  if(q.condition==="new")return {id:"cargurus",label:"CarGurus",href:"https://www.cargurus.com/",note:"Choose New and enter your criteria manually."};
  if(ids)p.set("makeModelTrimPaths",ids[0]+","+ids[0]+"/"+ids[1]);
  const note=[!ids?"Select make and model manually (ID not verified).":"",variant?`Select ${q.model} trim in Lexus ES results.`:"",q.fuel!=="any"?"Verify fuel type manually.":""].filter(Boolean).join(" ");
  return {id:"cargurus",label:"CarGurus",href:"https://www.cargurus.com/search?"+p.toString(),note:note||undefined};
}
export function buildExactMarketplaceLinks(q:ListingSearchParams): MarketplaceLink[]{
  const normalized={...q,...canonicalVehicle(q.make,q.model)};
  return [buildExactCarsComSearchLink(normalized),buildExactAutotraderLink(normalized),buildExactCarGurusLink(normalized)];
}
/** Cars.com fuel_type[] style slug (best-effort). */
function carsComFuelSlug(f: FuelType): string | undefined {
  if (f === "hybrid") return "hybrid";
  if (f === "electric") return "electric";
  return undefined;
}

/** Autotrader fuelTypeGroup query value */
function autotraderFuelGroup(f: FuelType): string | undefined {
  if (f === "electric") return "ELE";
  if (f === "hybrid") return "HYB";
  return undefined;
}

/** Autotrader bodyStyleGroup (best-effort; unknown values may be ignored by the site). */
function autotraderBodyGroup(t: CarType): string | undefined {
  const m: Partial<Record<CarType, string>> = {
    sedan: "SEDAN",
    suv: "SUV",
    truck: "TRUCKS",
    hatchback: "HATCHBACK",
    sports: "COUPE",
    minivan: "MINIVAN",
    luxury: "SEDAN",
    ev: "SUV",
  };
  return m[t];
}

function zip5(zip: string): string {
  const digits = (zip || "").replace(/\D/g, "").slice(0, 5);
  return digits.length === 5 ? digits : "90210";
}

/**
 * Price band for a card's search (already a range for grouped year-bands; widened
 * slightly and capped by tier max so the search isn't unrealistically narrow).
 */
export function listingPriceSearchBand(
  priceMin: number,
  priceMax: number,
  tierMax: number,
): { min: number; max: number } {
  const cap = Math.max(0, Math.floor(tierMax));
  const spread = Math.max(350, Math.round(priceMin * 0.08));
  const min = Math.min(Math.max(0,cap-1), Math.max(500, priceMin - spread));
  let max = Math.min(cap, Math.max(priceMax, priceMin) + spread);
  if (max <= min) max = cap;
  return { min, max };
}

export function buildSingleMarketplaceSearchLink(
  marketplace: MarketplaceId,
  opts: MarketplaceSearchOpts,
): MarketplaceLink {
  const zip = zip5(opts.zip);
  const makeS = slugPart(opts.make);
  const modelS = slugPart(opts.model);
  const yearMin = opts.yearMin;
  const yearMax = opts.yearMax;
  const used = opts.rowIsUsed;
  const { min: minP, max: maxPrice } = listingPriceSearchBand(
    opts.estimatedPriceMin,
    opts.estimatedPriceMax,
    opts.maxPrice,
  );

  const labels: Record<MarketplaceId, string> = {
    autotrader: "Autotrader",
    carscom: "Cars.com",
    cargurus: "CarGurus",
  };

  if (marketplace === "autotrader") {
    const atParams = new URLSearchParams();
    atParams.set("searchRadius", "50");
    atParams.set("zip", zip);
    atParams.set("startYear", String(yearMin));
    atParams.set("endYear", String(yearMax));
    atParams.set("minPrice", String(minP));
    atParams.set("maxPrice", String(maxPrice));
    const fg = autotraderFuelGroup(opts.fuel);
    if (fg) atParams.set("fuelTypeGroup", fg);
    const bg = autotraderBodyGroup(opts.primaryBodyType);
    if (bg) atParams.set("bodyStyleGroup", bg);
    const atSeg = used ? "used-cars" : "new-cars";
    return {
      id: "autotrader",
      label: labels.autotrader,
      href: `https://www.autotrader.com/cars-for-sale/${atSeg}/${makeS}/${modelS}?${atParams.toString()}`,
    };
  }

  if (marketplace === "carscom") {
    const cc = new URLSearchParams();
    cc.set("stock_type", used ? "used" : "new");
    appendCarsComVehicle(cc,opts.make,opts.model);
    // The exact model is the key; do not guess a body style from a catalog category.
    const fs = carsComFuelSlug(opts.fuel);
    if (fs) cc.append("fuel_slugs[]", fs);
    cc.set("year_min", String(yearMin));
    cc.set("year_max", String(yearMax));
    cc.set("zip", zip);
    cc.set("maximum_distance", "50");
    cc.set("price_min", String(minP));
    cc.set("price_max", String(maxPrice));
    return {
      id: "carscom",
      label: labels.carscom,
      href: `https://www.cars.com/shopping/results/?${cc.toString()}`,
    };
  }

  const cgModel =
    opts.fuel === "hybrid" && !opts.model.toLowerCase().includes("hybrid")
      ? `${opts.model} Hybrid`
      : opts.fuel === "electric" && !opts.model.toLowerCase().includes("electric") && !opts.model.toLowerCase().includes("ev")
        ? `${opts.model} Electric`
        : opts.model;

  const cg = new URLSearchParams();
  cg.set("searchZip", zip);
  cg.set("distance", "500");
  cg.set("searchType", used ? "USED" : "NEW");
  cg.set("minYear", String(yearMin));
  cg.set("maxYear", String(yearMax));
  cg.set("makeNames", opts.make);
  cg.set("modelNames", cgModel);
  cg.set("priceMin", String(minP));
  cg.set("priceMax", String(maxPrice));

  return {
    id: "cargurus",
    label: labels.cargurus,
    href: `https://www.cargurus.com/Cars/inventorylisting/viewDetailsFilterViewInventoryListing.action?${cg.toString()}`,
  };
}

// --- Peer marketplaces (Craigslist / Facebook) — opt-in; used listings only ---

export type PeerMarketplaceLink = {
  id: "craigslist" | "facebook";
  label: string;
  href: string;
};

/** Lower bound for Craigslist min_price to hide common $1 / $999 bait; scales with budget. */
export function peerBaitFilterMinPrice(maxPrice: number): number {
  const cap = Math.max(3000, Math.round(maxPrice / 500) * 500);
  let min = Math.max(1500, Math.floor(cap * 0.15));
  min = Math.min(min, cap - 500);
  if (min < 1500) min = 1500;
  if (min >= cap) min = Math.max(1000, Math.floor(cap * 0.25));
  return min;
}

/** Guess Craigslist `{subdomain}.craigslist.org` from US ZIP (fallback: losangeles). */
export function defaultCraigslistSubdomainFromZip(zip: string): string {
  const z = (zip || "").replace(/\D/g, "").slice(0, 5);
  if (z.length !== 5) return "losangeles";
  const p = z.slice(0, 3);
  const map: Record<string, string> = {
    "900": "losangeles",
    "901": "losangeles",
    "902": "losangeles",
    "903": "losangeles",
    "904": "losangeles",
    "905": "losangeles",
    "906": "losangeles",
    "907": "losangeles",
    "908": "losangeles",
    "910": "losangeles",
    "911": "losangeles",
    "912": "losangeles",
    "913": "losangeles",
    "914": "losangeles",
    "915": "losangeles",
    "916": "losangeles",
    "917": "losangeles",
    "918": "losangeles",
    "919": "losangeles",
    "920": "sandiego",
    "921": "sandiego",
    "941": "sfbay",
    "942": "sfbay",
    "943": "sfbay",
    "944": "sfbay",
    "945": "sfbay",
    "946": "sfbay",
    "947": "sfbay",
    "948": "sfbay",
    "949": "sfbay",
    "100": "newyork",
    "101": "newyork",
    "102": "newyork",
    "103": "newyork",
    "104": "newyork",
    "105": "newyork",
    "106": "newyork",
    "107": "newyork",
    "108": "newyork",
    "109": "newyork",
    "110": "newyork",
    "111": "newyork",
    "112": "newyork",
    "113": "newyork",
    "114": "newyork",
    "537": "madison",
    "535": "madison",
    "536": "madison",
    "532": "milwaukee",
    "531": "milwaukee",
    "606": "chicago",
    "607": "chicago",
    "608": "chicago",
    "752": "dallas",
    "753": "dallas",
    "770": "houston",
    "771": "houston",
    "772": "houston",
    "980": "seattle",
    "981": "seattle",
    "982": "seattle",
    "021": "boston",
    "022": "boston",
    "023": "boston",
    "024": "boston",
    "850": "phoenix",
    "851": "phoenix",
    "852": "phoenix",
    "853": "phoenix",
    "331": "miami",
    "332": "miami",
    "333": "miami",
  };
  return map[p] ?? "losangeles";
}

export const CRAIGSLIST_SITE_OPTIONS: { value: string; label: string }[] = [
  { value: "losangeles", label: "Los Angeles" },
  { value: "sandiego", label: "San Diego" },
  { value: "sfbay", label: "SF Bay Area" },
  { value: "newyork", label: "New York" },
  { value: "madison", label: "Madison" },
  { value: "milwaukee", label: "Milwaukee" },
  { value: "chicago", label: "Chicago" },
  { value: "dallas", label: "Dallas" },
  { value: "miami", label: "Miami" },
  { value: "seattle", label: "Seattle" },
  { value: "boston", label: "Boston" },
  { value: "phoenix", label: "Phoenix" },
  { value: "houston", label: "Houston" },
  { value: "atlanta", label: "Atlanta" },
  { value: "denver", label: "Denver" },
  { value: "philadelphia", label: "Philadelphia" },
  { value: "portland", label: "Portland, OR" },
];

export type PeerSearchOpts = {
  make: string;
  model: string;
  yearMin: number;
  yearMax: number;
  maxPrice: number;
  craigslistSubdomain: string;
  rowIsUsed: boolean;
  fuel: FuelType;
  primaryBodyType: CarType;
  estimatedPriceMin: number;
  estimatedPriceMax: number;
};

const CAR_TYPE_LABEL: Partial<Record<CarType, string>> = {
  sedan: "sedan",
  suv: "suv",
  truck: "truck",
  hatchback: "hatchback",
  luxury: "luxury",
  sports: "sports car",
  minivan: "minivan",
  ev: "electric",
};

function peerSearchQueryLine(opts: PeerSearchOpts): string {
  const bodyWord = CAR_TYPE_LABEL[opts.primaryBodyType] ?? "";
  const fuelWord =
    opts.fuel === "hybrid" ? "hybrid" : opts.fuel === "electric" ? "electric" : "";
  const yearWord =
    opts.yearMin === opts.yearMax ? String(opts.yearMin) : `${opts.yearMin}-${opts.yearMax}`;
  return [yearWord, opts.make, opts.model, fuelWord, bodyWord]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildPeerMarketplaceSingleLink(
  which: "craigslist" | "facebook",
  opts: PeerSearchOpts,
): PeerMarketplaceLink {
  const maxPrice = Math.max(5000, Math.round(opts.maxPrice / 500) * 500);
  const { min: minBand, max: maxBand } = listingPriceSearchBand(
    opts.estimatedPriceMin,
    opts.estimatedPriceMax,
    opts.maxPrice,
  );
  const minPrice = Math.max(peerBaitFilterMinPrice(maxPrice), minBand);
  const maxP = Math.min(maxPrice, maxBand);
  const sub = opts.craigslistSubdomain.replace(/[^a-z0-9-]/gi, "") || "losangeles";
  const q = peerSearchQueryLine(opts);

  if (which === "craigslist") {
    const clParams = new URLSearchParams();
    clParams.set("query", [opts.make,opts.model].join(" "));
    clParams.set("min_auto_year", String(opts.yearMin));
    clParams.set("max_auto_year", String(opts.yearMax));
    clParams.set("min_price", String(Math.max(0, Math.min(minPrice, maxP))));
    clParams.set("max_price", String(maxP));
    return {
      id: "craigslist",
      label: "Craigslist",
      href: `https://${sub}.craigslist.org/search/cta?${clParams.toString()}`,
    };
  }

  const fbHref = `https://www.facebook.com/marketplace/category/vehicles?query=${encodeURIComponent(q)}`;
  return {
    id: "facebook",
    label: "Facebook",
    href: fbHref,
  };
}
