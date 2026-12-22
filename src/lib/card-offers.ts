import {canonicalIssuer,canonicalNetwork} from "./card-brands";

export type CreditCardDto = {
  id: string;
  url: string;
  expires: string | null;
  feeWaived: boolean;
  pointValue: number | null;
  name: string;
  issuer: string;
  network: string;
  linkOnly: string | null;
  bonusValue: number;
  bonusDescription: string;
  annualFee: number | null;
  spendRequirement: string;
  spendTimeframe: string;
  minimumSpend: number | null;
  spendDays: number | null;
  isBusinessCard: boolean;
  cashbackOrTravel: "cashback" | "travel" | "mixed" | "unknown";
};

type RawOfferAmount = { amount?: unknown; currency?: unknown };

type RawOffer = {
  details?: unknown;
  expiration?: unknown;
  credits?: { description?: unknown }[];
  spend?: unknown;
  amount?: RawOfferAmount[];
  days?: unknown;
};

type RawCard = {
  cardId?: unknown;
  url?: unknown;
  isAnnualFeeWaived?: boolean;
  name?: unknown;
  issuer?: unknown;
  network?: unknown;
  currency?: unknown;
  isBusiness?: unknown;
  annualFee?: unknown;
  offers?: unknown;
  discontinued?: unknown;
};

const CPP_BY_CURRENCY: Record<string, number> = {
  DELTA: 1.2,
  UNITED: 1.3,
  ALASKA: 1.3,
  SOUTHWEST: 1.4,
  JETBLUE: 1.3,
  HILTON: 0.5,
  MARRIOTT: 0.7,
  IHG: 0.5,
  HYATT: 1.7,
  AMERICAN_EXPRESS: 1.0,
  CHASE: 1.0,
  AMEX_MR: 1.0,
  CHASE_UR: 1.0,
  CITI_TYP: 1.0,
  CAPITAL_ONE: 1.0,
  VENTURE: 1.0,
  CASH_BACK: 1.0,
  USD: 1.0,
  BANK_OF_AMERICA: 1.0,
  PENFED: 1.0,
  WELLS_FARGO: 1.0,
  BARCLAYS: 1.0,
  BREX: 1.0,
};

function centsPerPoint(currency: string): number {
  return CPP_BY_CURRENCY[currency] ?? 1.0;
}

/** Upstream uses USD `amount` as whole dollars; other currencies are points × cpp. */
function estimatedBonusUsd(points: number, currencyRaw: string): number {
  if (currencyRaw === "USD") {
    return Math.round(points * 100) / 100;
  }
  const cpp = centsPerPoint(currencyRaw);
  return Math.round(points * (cpp / 100) * 100) / 100;
}

/** e.g. AMERICAN_EXPRESS -> American Express, CHASE -> Chase */
function formatIssuerOrNetwork(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "Unknown";
  const s = value.trim();
  const special: Record<string, string> = {
    BANK_OF_AMERICA: "Bank of America",
    US_BANK: "U.S. Bank",
  };
  if (special[s]) return special[s];
  return s
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function parseFiniteNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

/** Human-readable program name for bonus copy (falls back to title-cased code). */
const CURRENCY_LABEL: Record<string, string> = {
  AMEX_MR: "Membership Rewards",
  CHASE_UR: "Chase Ultimate Rewards",
  CITI_TYP: "Citi ThankYou",
};

function formatCurrencyLabel(currency: string): string {
  return CURRENCY_LABEL[currency] ?? (["PNC","FNBO","TD","WEB_BANK","PENFED"].includes(currency) ? canonicalIssuer(currency) : formatIssuerOrNetwork(currency));
}

function inferCashbackOrTravel(
  currency: string,
): CreditCardDto["cashbackOrTravel"] {
  const upper = currency.toUpperCase();
  if (upper === "USD" || upper.includes("CASH")) return "cashback";
  if (
    [
      "BANK_OF_AMERICA",
      "PENFED",
      "AMERICAN_EXPRESS",
      "CHASE",
      "CITI",
      "CAPITAL_ONE",
      "WELLS_FARGO",
      "US_BANK",
    ].includes(upper)
  )
    return "mixed";
  return "travel";
}

function expiration(value: unknown) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return "invalid";
  const d = new Date(value);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
    ? value
    : "invalid";
}

// Public terms checked 2026-12-18. Quarantine conflicting source values
// until the feed changes. A personalized maximum cannot be ranked as assured.
function holdReason(issuer: string, name: string, amount: number, code: string) {
  if (
    issuer === "American Express" &&
    ["Gold", "Platinum", "Business Gold", "Business Platinum"].includes(name)
  )
    return "Personalized offer. Check your bonus and fee directly with Amex.";
  if (
    issuer === "Chase" &&
    ["Freedom Flex", "Freedom Unlimited"].includes(name) &&
    amount === 25000
  )
    return "Feed disagreed with the public Chase offer on Dec 18, 2026. See issuer for terms.";
  if (issuer === "Capital One" && name === "Savor" && estimatedBonusUsd(amount, code) !== 200)
    return "Feed disagreed with the public Capital One offer on Dec 21, 2026. Check current issuer terms.";
  return null;
}
export function netBonus(card: CreditCardDto) {
  if (
    card.linkOnly ||
    card.bonusValue <= 0 ||
    (card.annualFee == null && !card.feeWaived)
  )
    return null;
  return (
    Math.round(
      (card.bonusValue - (card.feeWaived ? 0 : card.annualFee!)) * 100,
    ) / 100
  );
}

/** Required average spend per 30 days, not a recommendation to spend more. */
export function monthlySpendRequired(card: Pick<CreditCardDto,"minimumSpend"|"spendDays"|"linkOnly">) {
  const {minimumSpend, spendDays} = card;
  if (card.linkOnly || minimumSpend == null || spendDays == null || !Number.isFinite(minimumSpend) || !Number.isFinite(spendDays) || minimumSpend < 0 || spendDays <= 0) return null;
  return Math.ceil(minimumSpend * 30 / spendDays * 100) / 100;
}

export function cardOffers(input: unknown, today: string): CreditCardDto[] {
  if (!Array.isArray(input)) return [];
  const cards = new Map<string, CreditCardDto>();
  for (const raw of input as RawCard[]) {
    if (
      !raw ||
      raw.discontinued ||
      !Array.isArray(raw.offers) ||
      typeof raw.name !== "string" ||
      typeof raw.cardId !== "string" ||
      !raw.cardId.trim() ||
      typeof raw.url !== "string"
    )
      continue;
    let url: URL;
    try {
      url = new URL(raw.url);
    } catch {
      continue;
    }
    if (url.protocol !== "https:") continue;
    for (const offer of raw.offers as RawOffer[]) {
      if (!offer) continue;
      const expires = expiration(offer.expiration);
      if (expires && (expires === "invalid" || expires < today)) continue;
      const spend = parseFiniteNumber(offer.spend);
      const days = parseFiniteNumber(offer.days);
      const points = parseFiniteNumber(offer.amount?.[0]?.amount);
      const credit = Array.isArray(offer.credits)
        ? offer.credits
            .map((c) => c?.description)
            .filter((c) => typeof c === "string" && c.trim())
            .join(" · ")
        : "";
      // A USD-denominated reward can use a different unit than the card's rewards program.
      const unit = offer.amount?.[0]?.currency ?? raw.currency;
      const code = typeof unit === "string" ? unit.trim().toUpperCase() : "";
      const conditions =
        typeof offer.details === "string" ? offer.details.trim() : "";
      if (
        spend == null ||
        spend < 0 ||
        days == null ||
        days <= 0 ||
        points == null ||
        points < 0 ||
        (!points && !credit) ||
        !code
      )
        continue;
      const reward =
        points > 0
          ? code === "USD"
            ? formatUsd(points) + " reward"
            : points.toLocaleString("en-US") +
              " " +
              formatCurrencyLabel(code) +
              " points"
          : "";
      const issuer = canonicalIssuer(raw.issuer, raw.name);
      const linkOnly =
        code !== "USD" &&
        points > 0 &&
        points < 1000 &&
        /statement credit/i.test(conditions)
          ? "The feed mixes points and statement credits. Check the issuer for terms."
          : holdReason(issuer, raw.name, points, code);
      cards.set(raw.cardId, {
        id: raw.cardId,
        url: url.href,
        name: raw.name,
        issuer,
        linkOnly,
        network: canonicalNetwork(raw.network),
        feeWaived: raw.isAnnualFeeWaived === true,
        annualFee: linkOnly ? null : parseFiniteNumber(raw.annualFee),
        expires,
        isBusinessCard: raw.isBusiness === true,
        bonusValue: linkOnly ? 0 : estimatedBonusUsd(points, code),
        pointValue:
          linkOnly || code === "USD" || !points ? null : centsPerPoint(code),
        bonusDescription: linkOnly
          ? ""
          : [reward, credit, conditions].filter(Boolean).join(" · "),
        spendRequirement: linkOnly
          ? ""
          : spend > 0 && spend < 1
            ? "See offer conditions"
            : formatUsd(spend),
        spendTimeframe: linkOnly ? "" : days + " days",
        minimumSpend: linkOnly || (spend > 0 && spend < 1) ? null : spend,
        spendDays: linkOnly ? null : days,
        cashbackOrTravel: inferCashbackOrTravel(code),
      });
      break;
    }
  }
  return [...cards.values()];
}
