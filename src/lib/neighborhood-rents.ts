import {normalizeArea} from "./international-neighborhood-rents";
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

/** Verified place-name examples only, not a source of rent values or ZIP mappings. */
const CITY_AREA_NAMES: Record<string,{names:string[];source:string}> = {
  tokyo:{names:["Shinjuku","Shibuya","Nakameguro"],source:"https://www.gotokyo.org/en/story/walks-and-tours/tokyo-itinerary/index.html"},
  seoul:{names:["Gangnam","Hongdae","Jongno"],source:"https://english.visitseoul.net/AboutSeoul"},
  osaka:{names:["Umeda","Namba","Tennoji"],source:"https://www.osaka-info.jp/en/information/useful-access/"},
  nyc:{names:["Williamsburg","Astoria","Jackson Heights"],source:"https://www.business.nyctourism.com/press-media/press-releases/nyc-company-invites-visitors-to-explore-queens-like-a-new-yorker"},
  la:{names:["Koreatown","Hollywood","Silver Lake"],source:"https://www.discoverlosangeles.com/visit/the-guide-to-koreatown-in-los-angeles"},
  sf:{names:["Mission District","Nob Hill","Sunset District"],source:"https://www.sftravel.com/neighborhoods"},
  boston:{names:["Back Bay","Allston","South End"],source:"https://www.boston.gov/neighborhoods?ID=8"},
  "milwaukee-wi":{names:["Bay View","Historic Third Ward"],source:"https://www.visitmilwaukee.org/plan-a-visit/areas-to-explore/bay-view/"},
  london:{names:["Camden","Shoreditch","Kensington"],source:"https://www.visitlondon.com/things-to-do/london-areas/hoxton-and-shoreditch"},
  paris:{names:["Montmartre","Marais","Saint-Germain"],source:"https://parisjetaime.com/eng/article/where-to-stay-in-paris-guide-and-directory-of-accommodation-by-neighbourhood-and-arrondissement-a1964"},
  seattle:{names:["Capitol Hill","Ballard","Fremont"],source:"https://visitseattle.org/things-to-do/neighborhoods/"},
};
export function neighborhoodNameExamples(cityId:string,snapshot:NeighborhoodRentSnapshot|null){
  const exact=snapshot?.cityId===cityId?snapshot:null;
  const labels=(exact?.options??[]).flatMap(o=>o.label?[o.label.replace(" (example ZIP)","")]:[]);
  const curated=CITY_AREA_NAMES[cityId];
  return {names:[...new Set([...labels,...(curated?.names??[])])],source:curated?.source??null};
}
export function neighborhoodPlaceholder(cityId:string,cityName:string,snapshot:NeighborhoodRentSnapshot|null){
  const names=neighborhoodNameExamples(cityId,snapshot).names.slice(0,3).map(n=>n.split(" / ")[0]);
  return names.length?"e.g. "+names.join(", "):"Neighborhood in "+cityName;
}

/** Only unambiguous named proxies or ZIPs from the selected city's dataset qualify. */
export function resolveNeighborhoodZip(snapshot: NeighborhoodRentSnapshot|null,name:string){
 const q=normalizeArea(name);if(!q||!snapshot)return "";
 const matches=snapshot.options.filter(o=>o.zip===q||o.label?.replace(" (example ZIP)","").split(" / ").some(x=>normalizeArea(x)===q)||normalizeArea(o.label?.replace(" (example ZIP)","")??"")===q);
 return matches.length===1?matches[0].zip:"";
}
