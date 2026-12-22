export interface FearGreedSnapshot {
  score: number;
  label: string;
  source: string;
  asOf: string;
}

/** Alternative.me publishes a daily crypto sentiment index, not equity sentiment. */
export function parseFearGreed(raw: unknown, now = Date.now()): FearGreedSnapshot {
  const entry = (raw as { data?: Array<{ value?: string; value_classification?: string; timestamp?: string }> } | null)?.data?.[0];
  const score = Number(entry?.value);
  const time = Number(entry?.timestamp) * 1000;
  if (!entry?.value?.trim() || !Number.isInteger(score) || score < 0 || score > 100 ||
      !entry.value_classification?.trim() || !Number.isFinite(time) || time > now || now - time > 48 * 3600000)
    throw Error("Missing, invalid or stale crypto sentiment");
  return {score, label: entry.value_classification, source: "Alternative.me", asOf: new Date(time).toISOString()};
}

export async function fetchCryptoFearGreed(): Promise<FearGreedSnapshot> {
  const res = await fetch("https://api.alternative.me/fng/?limit=1", {
    cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("Sentiment feed unavailable");
  return parseFearGreed(await res.json());
}
