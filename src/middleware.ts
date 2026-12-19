import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Basic per-IP throttle for /api/report (fans out to both Finnhub and Yahoo per
 * request — the most expensive route to hammer). In-memory, so it resets on cold
 * start and doesn't coordinate across serverless instances — a real distributed
 * limiter would need Redis/KV. Good enough as a floor against accidental hammering
 * on a low-traffic personal project; not a defense against a determined attacker.
 */
const RATE_LIMITED_PREFIXES = ["/api/report"];
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const requestLog = new Map<string, number[]>();

function clientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

const MAX_TRACKED_IPS = 5000;

function isRateLimited(request: NextRequest): boolean {
  const ip = clientIp(request);
  const now = Date.now();
  const recent = (requestLog.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  requestLog.set(ip, recent);

  // Prevent unbounded growth on a long-warm instance — drop the oldest-touched entries.
  if (requestLog.size > MAX_TRACKED_IPS) {
    const oldestFirst = [...requestLog.entries()].sort(
      (a, b) => Math.max(...a[1]) - Math.max(...b[1]),
    );
    for (const [staleIp] of oldestFirst.slice(0, requestLog.size - MAX_TRACKED_IPS)) {
      requestLog.delete(staleIp);
    }
  }

  return recent.length > MAX_REQUESTS_PER_WINDOW;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const matched = RATE_LIMITED_PREFIXES.some((p) => pathname.startsWith(p));
  if (matched && isRateLimited(request)) {
    return NextResponse.json(
      { error: "Too many requests — please slow down." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
