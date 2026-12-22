export type NeighborhoodRentOption = { zip: string; marketRent: number; label?: string; areaSource?: string };
export type NeighborhoodRentSnapshot = { cityId: string; date: string; cityRent: number | null; options: NeighborhoodRentOption[] };
export const ZORI_SOURCE = "https://www.zillow.com/research/data/";
export const ZORI_METHOD = "https://www.zillow.com/research/methodology-zori-repeat-rent/";

/** Market-rent ratio adjusts a modeled bedroom-specific shelter rent. It does not
 * make the typical all-bedroom rent a bedroom-specific observation. */
export function neighborhoodRentEstimate(baseRent: number, snapshot: NeighborhoodRentSnapshot | null, zip: string) {
  const area=snapshot?.options.find(o=>o.zip===zip);
  const cityRent=snapshot?.cityRent;
  if (!area||!cityRent||cityRent<=0||!Number.isFinite(baseRent)||baseRent<0||!Number.isFinite(area.marketRent)||area.marketRent<=0)return null;
  const ratio=area.marketRent/cityRent;
  return {zip,cityRent,marketRent:area.marketRent,ratio,estimatedRent:Math.round(baseRent*ratio),date:snapshot!.date};
}
