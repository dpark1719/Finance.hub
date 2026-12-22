// Canonical catalog labels. Keep raw issuer codes distinct from payment networks.
export const ISSUER_ALIASES: Record<string, string[]> = {
  "American Express": ["AMERICAN_EXPRESS", "Amex"],
  Chase: ["CHASE"],
  "Bank of America": ["BANK_OF_AMERICA", "BOA", "BoA", "BofA", "Bank of America (BoA)"],
  "U.S. Bank": ["US_BANK", "US Bank", "USBank"],
  "Capital One": ["CAPITAL_ONE"],
  Citi: ["CITI"],
  "Wells Fargo": ["WELLS_FARGO"],
  Barclays: ["BARCLAYS"],
  Synchrony: ["SYNCHRONY"],
  FNBO: ["FNBO", "First National Bank of Omaha"],
  PNC: ["PNC", "PNC Bank"],
  TD: ["TD", "TD Bank"],
  PenFed: ["PENFED", "PenFed Credit Union"],
  Comenity: ["COMENITY", "Comenity Bank"],
  Brex: ["BREX"],
  Discover: ["DISCOVER"],
  WebBank: ["WEB_BANK", "Web Bank"],
  "First Electronic Bank": ["First Electronic Bank", "FEB"],
};
function key(s: string) { return s.toLowerCase().replace(/[^a-z0-9]/g,""); }
const lookup = new Map(Object.entries(ISSUER_ALIASES).flatMap(([label,aliases]) => [label,...aliases].map(alias => [key(alias),label] as const)));

export function canonicalIssuer(raw: unknown, cardName = ""): string {
  if (typeof raw !== "string" || !raw.trim()) return "Unknown";
  if (key(raw) === "first") {
    // FIRST ambiguously groups two different banks in the community feed.
    // Official ANA disclosures identify FNBO; Cardless disclosures identify FEB.
    if (/^ANA Card\b/i.test(cardName)) return "FNBO";
    if (/^(LATAM Airlines|Cardless Qatar|Avianca LifeMiles)\b/i.test(cardName)) return "First Electronic Bank";
    return "First (feed label)";
  }
  return lookup.get(key(raw)) ?? raw.trim().replaceAll("_"," ");
}

export function issuerSearchText(raw: string, cardName = ""): string {
  const canonical = canonicalIssuer(raw,cardName);
  return [canonical,...(ISSUER_ALIASES[canonical]??[]),raw].join(" ").toLowerCase();
}
export function issuerMatchesQuery(raw: string, query: string, cardName = ""): boolean {
  const q = query.trim().toLowerCase();
  return issuerSearchText(raw,cardName).includes(q) || (!!key(q) && key(issuerSearchText(raw,cardName)).includes(key(q)));
}

export function canonicalNetwork(raw: unknown): string {
  if(typeof raw !== "string" || !raw.trim())return "Unknown";
  return ({"visa":"Visa","mastercard":"Mastercard","americanexpress":"American Express","amex":"American Express","discover":"Discover"} as Record<string,string>)[key(raw)] ?? raw.trim().replaceAll("_"," ");
}

// Only local marks whose provenance is listed in public/brands/README.md.
const ICONS: Record<string,string> = {
  "American Express":"/networks/amex.svg", Discover:"/networks/discover.svg",
  Chase:"chase", Citi:"citi", "Capital One":"capital-one", "Wells Fargo":"wells-fargo",
  "Bank of America":"bank-of-america", "U.S. Bank":"us-bank", Barclays:"barclays",
  PNC:"pnc", TD:"td", FNBO:"fnbo", Synchrony:"synchrony", Brex:"brex",
  WebBank:"webbank","First Electronic Bank":"first-electronic-bank",
  Bilt:"bilt", oneworld:"oneworld", Rakuten:"rakuten", "Star Alliance":"star-alliance", SkyTeam:"skyteam",
};
export function brandIcon(label: string): string | undefined {
  const icon = ICONS[label] ?? ICONS[canonicalIssuer(label)];
  return icon ? icon.startsWith("/") ? icon : "/brands/"+icon+".png" : undefined;
}
export const PROGRAM_ISSUER: Record<string,string> = {chase:"Chase",amex:"American Express",capital:"Capital One",citi:"Citi",wells:"Wells Fargo",bilt:"Bilt"};
