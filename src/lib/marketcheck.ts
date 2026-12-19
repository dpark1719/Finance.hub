/**
 * MarketCheck listing search (Path B — REVIEW.md Track 1). Free developer tier,
 * API-key signup, rate-limited. Requires MARKETCHECK_API_KEY (see .env.example);
 * `searchListings` returns { ok: false, reason: "not_configured" } when unset so
 * callers can fall back to the synthetic estimate (car-data.ts's usedCarPrice) with a
 * clear "no live listings — showing an estimate" label, per REVIEW.md's fallback plan.
 *
 * Field shapes (build.make/model/year, price, miles, dealer.name/city/state, vdp_url,
 * fuel_type=Electric|Hybrid) confirmed live against a real API key.
 */

import { getMarketCheckApiKey } from "./server-env";
import type { FuelType } from "./car-data";

export type ListingSearchParams = {
  make: string;
  model: string;
  yearMin: number;
  yearMax: number;
  zip: string;
  priceMin: number;
  priceMax: number;
  fuel: FuelType;
  radiusMiles?: number;
};

export type Listing = {
  id: string;
  make: string;
  model: string;
  year: number;
  price: number;
  mileage: number | null;
  dealerName: string | null;
  city: string | null;
  state: string | null;
  vdpUrl: string;
};

export type ListingSearchResult =
  | { ok: true; listings: Listing[] }
  | { ok: false; reason: "not_configured" | "rate_limited" | "error" };

const MARKETCHECK_BASE = "https://mc-api.marketcheck.com/v2/search/car/active";

function fuelToMarketCheck(fuel: FuelType): string | undefined {
  if (fuel === "electric") return "Electric";
  if (fuel === "hybrid") return "Hybrid";
  return undefined;
}

export async function searchListings(
  params: ListingSearchParams,
): Promise<ListingSearchResult> {
  const apiKey = getMarketCheckApiKey();
  if (!apiKey) return { ok: false, reason: "not_configured" };

  const qs = new URLSearchParams();
  qs.set("api_key", apiKey);
  qs.set("make", params.make);
  qs.set("model", params.model);
  qs.set("year_range", `${params.yearMin}-${params.yearMax}`);
  qs.set("price_range", `${params.priceMin}-${params.priceMax}`);
  qs.set("zip", params.zip);
  qs.set("radius", String(params.radiusMiles ?? 50));
  qs.set("rows", "12");
  const fuelType = fuelToMarketCheck(params.fuel);
  if (fuelType) qs.set("fuel_type", fuelType);

  let res: Response;
  try {
    res = await fetch(`${MARKETCHECK_BASE}?${qs.toString()}`, {
      headers: { Accept: "application/json" },
    });
  } catch {
    return { ok: false, reason: "error" };
  }

  if (res.status === 429) return { ok: false, reason: "rate_limited" };
  if (!res.ok) return { ok: false, reason: "error" };

  try {
    const data = (await res.json()) as {
      listings?: Array<{
        id: string;
        build?: { make?: string; model?: string; year?: number };
        price?: number;
        miles?: number;
        dealer?: { name?: string; city?: string; state?: string };
        vdp_url?: string;
      }>;
    };
    const listings: Listing[] = (data.listings ?? []).map((l) => ({
      id: l.id,
      make: l.build?.make ?? params.make,
      model: l.build?.model ?? params.model,
      year: l.build?.year ?? params.yearMin,
      price: l.price ?? 0,
      mileage: l.miles ?? null,
      dealerName: l.dealer?.name ?? null,
      city: l.dealer?.city ?? null,
      state: l.dealer?.state ?? null,
      vdpUrl: l.vdp_url ?? "",
    }));
    return { ok: true, listings };
  } catch {
    return { ok: false, reason: "error" };
  }
}
