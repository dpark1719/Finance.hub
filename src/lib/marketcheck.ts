import { getMarketCheckApiKey } from "./server-env";

import type { ListingSearchParams } from "./car-search";
export {parseSearch, type ListingSearchParams} from "./car-search";

type RawListing = {
  id?: string;
  vin?: string;
  price?: number;
  miles?: number;
  dist?: number;
  last_seen_at?: number;
  dealer?: { name?: string; city?: string; state?: string };
  vdp_url?: string;
  inventory_type?: string;
  build?: { year?: number; make?: string; model?: string; trim?: string; fuel_type?: string };
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function qualifyListings(
  rows: RawListing[],
  q: ListingSearchParams,
  now = Date.now(),
) {
  const unique = new Set<string>();
  return rows
    .flatMap((row) => {
      const { id, vin, price, miles, dist, build, dealer, vdp_url } = row ?? {};
      const seen = Number(row?.last_seen_at) * 1000;
      const year = build?.year;
      const fuel = build?.fuel_type?.toLowerCase() ?? "";
      if (
        !id ||
        !build?.make ||
        !build.model ||
        !year ||
        !vdp_url ||
        !Number.isFinite(seen) ||
        seen > now + 60000 ||
        now - seen > 72 * 3600000 ||
        !Number.isFinite(price) ||
        !price ||
        price < q.priceMin ||
        price > q.priceMax ||
        miles == null ||
        !Number.isFinite(miles) ||
        miles < 0 ||
        miles > q.maxMiles ||
        dist == null ||
        !Number.isFinite(dist) ||
        dist < 0 ||
        dist > q.radiusMiles ||
        year < q.yearMin ||
        year > q.yearMax ||
        row.inventory_type?.toLowerCase() !== q.condition ||
        norm(build.make) !== norm(q.make) ||
        norm(build.model) !== norm(q.model) ||
        (q.fuel === "electric" && fuel !== "electric") ||
        (q.fuel === "hybrid" && !fuel.includes("hybrid")) ||
        (q.fuel === "gas" &&
          (!/unleaded|gasoline|gas|petrol/.test(fuel) ||
            fuel.includes("hybrid"))) ||
        unique.has(vin || id)
      )
        return [];
      try {
        if (new URL(vdp_url).protocol !== "https:") return [];
      } catch {
        return [];
      }
      unique.add(vin || id);
      return [
        {
          id,
          price,
          miles,
          dist,
          year,
          make: build.make,
          model: build.model,
          trim: typeof build.trim === "string" && build.trim.trim() ? build.trim.trim() : null,
          dealer: [dealer?.name, dealer?.city, dealer?.state]
            .filter(Boolean)
            .join(", "),
          url: vdp_url,
          seen: new Date(seen).toISOString(),
        },
      ];
    })
    .sort((a, b) => a.price - b.price);
}

export async function searchListings(q: ListingSearchParams) {
  const key = getMarketCheckApiKey();
  if (!key) throw Error("not_configured");
  const params = new URLSearchParams({
    api_key: key,
    make: q.make,
    model: q.model,
    zip: q.zip,
    car_type: q.condition,
    year_range: q.yearMin + "-" + q.yearMax,
    price_range: q.priceMin + "-" + q.priceMax,
    miles_range: "0-" + q.maxMiles,
    radius: String(q.radiusMiles),
    rows: "24",
  });
  if (q.fuel === "electric" || q.fuel === "hybrid")
    params.set("fuel_type", q.fuel === "electric" ? "Electric" : "Hybrid");
  const res = await fetch(
    "https://mc-api.marketcheck.com/v2/search/car/active?" + params,
    {
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    },
  );
  if (!res.ok) throw Error(res.status === 429 ? "rate_limited" : "unavailable");
  const data = await res.json();
  if (!Array.isArray(data.listings)) throw Error("unavailable");
  return {
    checkedAt: new Date().toISOString(),
    examined: data.listings.length as number,
    listings: qualifyListings(data.listings, q),
  };
}
