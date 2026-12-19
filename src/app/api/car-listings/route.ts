import { unstable_cache } from "next/cache";
import { searchListings, type ListingSearchParams } from "@/lib/marketcheck";
import type { FuelType } from "@/lib/car-data";
import { NextRequest, NextResponse } from "next/server";

const FUEL_VALUES: FuelType[] = ["gas", "hybrid", "electric"];

function parseParams(req: NextRequest): ListingSearchParams | null {
  const sp = req.nextUrl.searchParams;
  const make = sp.get("make")?.trim();
  const model = sp.get("model")?.trim();
  const yearMin = Number(sp.get("yearMin"));
  const yearMax = Number(sp.get("yearMax"));
  const zip = sp.get("zip")?.trim();
  const priceMin = Number(sp.get("priceMin"));
  const priceMax = Number(sp.get("priceMax"));
  const fuelRaw = sp.get("fuel") ?? "gas";
  const fuel = FUEL_VALUES.includes(fuelRaw as FuelType) ? (fuelRaw as FuelType) : "gas";

  if (!make || !model || !zip || !Number.isFinite(yearMin) || !Number.isFinite(yearMax)) {
    return null;
  }
  return {
    make,
    model,
    yearMin,
    yearMax,
    zip,
    priceMin: Number.isFinite(priceMin) ? priceMin : 0,
    priceMax: Number.isFinite(priceMax) ? priceMax : 200_000,
    fuel,
  };
}

/** Cached per query-shape for an hour — free-tier request volume is limited, so
 * results shouldn't be re-queried on every filter tweak (REVIEW.md's fallback plan). */
const getCachedListings = unstable_cache(
  async (params: ListingSearchParams) => searchListings(params),
  ["car-listings-v1"],
  { revalidate: 3600 },
);

export async function GET(req: NextRequest) {
  const params = parseParams(req);
  if (!params) {
    return NextResponse.json({ ok: false, reason: "error", error: "Missing required params" }, { status: 400 });
  }
  const result = await getCachedListings(params);
  return NextResponse.json(result);
}
