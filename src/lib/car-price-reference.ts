import {CARS, usedCarPrice} from "./car-data";
import {slugPart} from "./car-marketplace-links";
import type {ListingSearchParams} from "./car-search";
const token=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
export function modeledVehicleReference(q:ListingSearchParams,currentYear=new Date().getFullYear()){
  const rawModel=token(q.model), make=token(q.make);
  const matches=CARS.filter(c=>token(c.make)===make && [token(c.model),make+token(c.model)].includes(rawModel));
  if(!matches.length)return null;
  const points=matches.flatMap(c=>{
    const first=Math.max(c.years[0],q.yearMin,currentYear-10);
    const last=Math.min(c.years[1],q.yearMax,currentYear);
    if(first>last)return [];
    if(q.condition==="new")return last>=currentYear-1?[c.msrp]:[];
    return [usedCarPrice(c,currentYear-first),usedCarPrice(c,currentYear-last)];
  });
  if(!points.length)return null;
  return {low:Math.min(...points),high:Math.max(...points),yearMin:Math.max(q.yearMin,currentYear-10),yearMax:Math.min(q.yearMax,currentYear)};
}
export function listingReference(prices:number[]){
  const sorted=prices.filter(p=>Number.isFinite(p)&&p>0).sort((a,b)=>a-b);
  if(sorted.length<3)return null;
  const i=Math.floor(sorted.length/2);
  return {n:sorted.length,low:sorted[0],high:sorted[sorted.length-1],median:sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2};
}
/** Link to the provider's own public research page; no KBB valuation data is copied.
 * KBB requires a selected year/trim/mileage/condition/ZIP for an actual price.
 */
export function kbbResearchLink(make:string,model:string,year:number){
  const m=slugPart(make),raw=slugPart(model);
  const v=raw.startsWith(m+"-")?raw.slice(m.length+1):raw;
  if(!m||!v||!Number.isSafeInteger(year)||year<1990)return "https://www.kbb.com/car-values/";
  // KBB files ES 300h and ES 350 under the ES family page.
  if(m==="lexus" && /^es-?(300h|350)$/.test(v))return `https://www.kbb.com/lexus/es/${year}/`;
  return `https://www.kbb.com/${m}/${v}/${year}/`;
}
