import { unstable_cache } from "next/cache";
import { parseSearch, searchListings } from "@/lib/marketcheck";
import { NextRequest, NextResponse } from "next/server";

// Only successful reads are cached. Enforce age even during background revalidation.
const cached = unstable_cache(searchListings, ["inventory-v2"], {
  revalidate: 900,
});
export async function GET(req: NextRequest) {
  const query = parseSearch(req.nextUrl.searchParams);
  if (!query)
    return NextResponse.json(
      { error: "Check ZIP, model, years, mileage and price limits." },
      { status: 400 },
    );
  try {
    const data = await cached(query);
    if (Date.now() - Date.parse(data.checkedAt) > 16 * 60000)
      throw Error("unavailable");
    return NextResponse.json(
      {
        ...data,
        listings: data.listings.filter(
          (x) => Date.now() - Date.parse(x.seen) <= 72 * 3600000,
        ),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    const error =
      reason === "not_configured"
        ? "Dealer inventory is not enabled. Use the marketplace links below."
        : reason === "rate_limited"
          ? "Dealer search limit reached. Try later."
          : "Fresh listings unavailable. Retry or use the marketplace links.";
    return NextResponse.json(
      { error },
      { status: reason === "rate_limited" ? 429 : 503 },
    );
  }
}
