import { CARS } from "./car-data";

export type ListingSearchParams = {
  make: string;
  model: string;
  zip: string;
  yearMin: number;
  yearMax: number;
  priceMin: number;
  priceMax: number;
  maxMiles: number;
  radiusMiles: number;
  condition: "used" | "new";
  fuel: "any" | "gas" | "hybrid" | "electric";
};

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, "");
export function canonicalVehicle(make: string, model: string) {
  const mk=compact(make), md=compact(model);
  const catalog=CARS.find(c=>compact(c.make)===mk && (compact(c.model)===md || mk+compact(c.model)===md));
  if(catalog)return {make:catalog.make, model:catalog.model};
  // Verified Lexus ES provider trim variants (the model family is ES).
  if(mk==="lexus" && /^(?:lexus)?es(?:300h|350)$/.test(md)){
    return {make:"Lexus",model:md.endsWith("300h")?"ES 300h":"ES 350"};
  }
  return {make:CARS.find(c=>compact(c.make)===mk)?.make??make,model};
}

export function parseSearch(sp: URLSearchParams): ListingSearchParams | null {
  const make = sp.get("make")?.trim(),
    model = sp.get("model")?.trim(),
    zip = sp.get("zip")?.trim();
  const fuel = sp.get("fuel") || "any",
    condition = sp.get("condition");
  const yearMin = Number(sp.get("yearMin")),
    yearMax = Number(sp.get("yearMax"));
  const priceMin = Number(sp.get("priceMin")),
    priceMax = Number(sp.get("priceMax"));
  const maxMiles = Number(sp.get("maxMiles")),
    radiusMiles = Number(sp.get("radiusMiles"));
  if (
    !make ||
    !model ||
    [make, model].some((x) => !/^[-\p{L}\p{N} .&+]{1,48}$/u.test(x)) ||
    !zip ||
    !/^\d{5}$/.test(zip) ||
    zip === "00000" ||
    (condition !== "used" && condition !== "new") ||
    (fuel !== "any" &&
      fuel !== "gas" &&
      fuel !== "hybrid" &&
      fuel !== "electric") ||
    ![yearMin, yearMax, priceMin, priceMax, maxMiles, radiusMiles].every(
      Number.isSafeInteger,
    ) ||
    yearMin < 1980 ||
    yearMin > yearMax ||
    yearMax > new Date().getFullYear() + 1 ||
    priceMin < 0 ||
    priceMax < Math.max(1, priceMin) ||
    priceMax > 1000000 ||
    maxMiles <= 0 ||
    maxMiles > 500000 ||
    ![25, 50, 100, 200].includes(radiusMiles)
  )
    return null;
  return {
    ...canonicalVehicle(make,model),
    zip,
    yearMin,
    yearMax,
    priceMin,
    priceMax,
    maxMiles,
    radiusMiles,
    condition,
    fuel,
  };
}

