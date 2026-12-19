import { NextRequest, NextResponse } from "next/server";

/**
 * Reverse-geocodes browser Geolocation coordinates to a US ZIP code via OpenStreetMap
 * Nominatim (free, no key). Proxied server-side rather than called from the client so
 * we can send Nominatim's required descriptive User-Agent and keep this to the
 * on-demand "use my location" click (Nominatim's usage policy caps at ~1 req/sec,
 * which a single button click never approaches).
 */
export async function GET(req: NextRequest) {
  const lat = req.nextUrl.searchParams.get("lat");
  const lon = req.nextUrl.searchParams.get("lon");
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!lat || !lon || !Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
    return NextResponse.json({ error: "lat and lon are required" }, { status: 400 });
  }

  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "finance.hub (car-affordability ZIP lookup)" },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json({ error: `Reverse geocode failed (${res.status})` }, { status: 502 });
    }
    const data = (await res.json()) as { address?: Record<string, string> };
    const postcode = data.address?.postcode?.trim();
    const zip = postcode ? postcode.slice(0, 5) : null;
    if (!zip || !/^\d{5}$/.test(zip)) {
      return NextResponse.json({ error: "Could not resolve a ZIP code for this location" }, { status: 404 });
    }
    return NextResponse.json({ zip });
  } catch {
    return NextResponse.json({ error: "Network error" }, { status: 502 });
  }
}
