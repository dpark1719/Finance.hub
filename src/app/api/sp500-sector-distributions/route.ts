import { getCachedSectorDistributions } from "@/lib/sp500-sector-distributions-build";
import { NextResponse } from "next/server";

/** Cold build: ~500 Yahoo quoteSummary calls with bounded concurrency (mirrors sp500-top-upside). */
export const maxDuration = 120;

export const runtime = "nodejs";

export async function GET() {
  try {
    const data = await getCachedSectorDistributions();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Sector distributions build failed";
    console.error("[api/sp500-sector-distributions]", e);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
