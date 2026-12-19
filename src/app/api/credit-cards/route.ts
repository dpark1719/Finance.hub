import { NextResponse } from "next/server";
import { cardOffers } from "@/lib/card-offers";

const repo = "andenacitelli/credit-card-bonuses-api";
const path = "exports/data.json";

async function feedRevision() {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${repo}/commits?path=${path}&per_page=1`,
      {
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(5500),
      },
    );
    if (!response.ok) return null;
    const row = (await response.json())?.[0];
    const date = Date.parse(row?.commit?.committer?.date);
    return Number.isFinite(date) && /^[a-f0-9]{40}$/.test(row?.sha)
      ? { sha: row.sha, date }
      : null;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const revision = await feedRevision();
    const res = await fetch(
      `https://raw.githubusercontent.com/${repo}/${revision?.sha ?? "master"}/${path}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(8500),
      },
    );
    if (!res.ok) throw Error();
    const checkedAt = new Date();
    const cards = cardOffers(
      await res.json(),
      checkedAt.toISOString().slice(0, 10),
    );
    if (!cards.length) throw Error();
    return NextResponse.json(cards, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Checked-At": checkedAt.toISOString(),
        "X-Source-Date": revision
          ? new Date(revision.date).toISOString()
          : "unknown",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Card offers could not be verified. Please retry later." },
      { status: 502 },
    );
  }
}
