import { unstable_cache } from "next/cache";
import { fetchCryptoFearGreed } from "@/lib/fear-greed";
import { NextResponse } from "next/server";

// Cache successful snapshots only, never a provider outage.
const getCachedFearGreed = unstable_cache(fetchCryptoFearGreed, ["crypto-fear-greed-v2"], { revalidate: 600 });
export async function GET() {
  try {
    const data = await getCachedFearGreed();
    if (Date.now() - Date.parse(data.asOf) > 48 * 3600000) throw Error("Stale");
    return NextResponse.json(data, {headers: {"Cache-Control": "private, no-store"}});
  } catch {
    return NextResponse.json({score:null, label:null, source:"Alternative.me", error:"Crypto sentiment feed unavailable. Try again."}, {status:503, headers:{"Cache-Control":"no-store"}});
  }
}
