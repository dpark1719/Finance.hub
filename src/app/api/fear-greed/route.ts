import { unstable_cache } from "next/cache";
import { fetchCnnFearGreed } from "@/lib/fear-greed";
import { NextResponse } from "next/server";

/** Market-wide, not stock-specific — lives on the /stocks dashboard, not per-report
 * (REVIEW.md: identical grade on every ticker adds no discriminating signal there). */
const getCachedFearGreed = unstable_cache(
  async () => fetchCnnFearGreed(),
  ["fear-greed-v1"],
  { revalidate: 600 },
);

export async function GET() {
  const data = await getCachedFearGreed();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
