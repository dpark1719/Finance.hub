import { getMarketCheckApiKey } from "./server-env";

import { canonicalVehicle, type ListingSearchParams } from "./car-search";
import { listingReference } from "./car-price-reference";
export {parseSearch, type ListingSearchParams} from "./car-search";

type RawListing = {
  id?: string;
  vin?: string;
  price?: number;
  miles?: number;
  dist?: number;
  last_seen_at?: number;
  dealer?: { name?: string; city?: string; state?: string };
  vdp_url?: string;
  inventory_type?: string;
  build?: { year?: number; make?: string; model?: string; trim?: string; fuel_type?: string; powertrain_type?: string };
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]/g, "");
export const LIVE_RADIUS_LIMIT = 100;
export function providerVehicle(q:Pick<ListingSearchParams,"make"|"model">) {
  const v=canonicalVehicle(q.make,q.model);
  if(norm(v.make)==="lexus" && ["es300h","es350"].includes(norm(v.model))){
    return {make:v.make,model:"ES",trimPrefix:norm(v.model).endsWith("300h")?"300h":"350",powertrain:norm(v.model).endsWith("300h")?"HEV":"Combustion"};
  }
  return {make:v.make,model:v.model,trimPrefix:null,powertrain:null};
}
function matchingFuel(build:NonNullable<RawListing["build"]>,fuel:ListingSearchParams["fuel"]){
  const p=(build.powertrain_type??"").toUpperCase();
  const f=(build.fuel_type??"").toLowerCase();
  if(fuel==="any")return true;
  if(p){
    if(fuel==="electric")return p==="BEV";
    if(fuel==="hybrid")return ["HEV","PHEV","MHEV","EREV"].includes(p);
    return p==="COMBUSTION" && /unleaded|gasoline|gas|petrol/.test(f) && !/diesel|electric|hybrid/.test(f);
  }
  if(fuel==="electric")return f==="electric";
  if(fuel==="hybrid")return /hybrid|electric\s*\/\s*(?:unleaded|premium|gasoline)/.test(f);
  return /unleaded|gasoline|gas|petrol/.test(f)&&!/hybrid|electric|diesel/.test(f);
}
function qualifiedRows(rows:RawListing[],q:ListingSearchParams,now:number,local:boolean) {
  const unique=new Set<string>();
  const v=providerVehicle(q);
  return rows.filter(row=>{
    const {id,vin,price,miles,dist,build,vdp_url}=row??{};
    const seen=Number(row?.last_seen_at)*1000;
    if(!id||!build?.make||!build.model||!build.year||!vdp_url||!Number.isFinite(seen)||seen>now+60000||now-seen>72*3600000||
      !Number.isFinite(price)||!price||price<q.priceMin||price>q.priceMax||miles==null||!Number.isFinite(miles)||miles<0||miles>q.maxMiles||
      (local&&(dist==null||!Number.isFinite(dist)||dist<0||dist>q.radiusMiles))||build.year<q.yearMin||build.year>q.yearMax||
      row.inventory_type?.toLowerCase()!==q.condition||norm(build.make)!==norm(v.make)||
      (v.trimPrefix?!(norm(build.model)===norm(v.model)&&norm(build.trim??"").startsWith(v.trimPrefix))&&norm(build.model)!==norm(canonicalVehicle(q.make,q.model).model):norm(build.model)!==norm(v.model))||
      !matchingFuel(build,q.fuel)||unique.has(vin||id))return false;
    // A normalized family trim must stay specific, even if the provider broadens its query.
    if(v.trimPrefix&&v.powertrain==="HEV"&&!matchingFuel(build,"hybrid"))return false;
    if(v.trimPrefix&&v.powertrain==="Combustion"&&!matchingFuel(build,"gas"))return false;
    try {if(new URL(vdp_url).protocol!=="https:")return false;}catch{return false;}
    unique.add(vin||id);
    return true;
  });
}
export function qualifyListings(rows:RawListing[],q:ListingSearchParams,now=Date.now()){
  return qualifiedRows(rows,q,now,true).map(row=>{
    const b=row.build!;
    return {id:row.id!,price:row.price!,miles:row.miles!,dist:row.dist!,year:b.year!,make:b.make!,model:b.model!,trim:b.trim?.trim()||null,
      dealer:[row.dealer?.name,row.dealer?.city,row.dealer?.state].filter(Boolean).join(", "),url:row.vdp_url!,seen:new Date(row.last_seen_at!*1000).toISOString()};
  }).sort((a,b)=>a.price-b.price);
}
export function nationwidePriceReference(rows:RawListing[],q:ListingSearchParams,now=Date.now()){
  // Fresh for the entire 15-minute cache life, not a mixed local/nationwide pool.
  return listingReference(qualifiedRows(rows,q,now,false).filter(r=>now-Number(r.last_seen_at)*1000<=71.75*3600000).map(r=>r.price!));
}
export function marketcheckParams(q:ListingSearchParams,local:boolean) {
  const v=providerVehicle(q);
  const params=new URLSearchParams({make:v.make,model:v.model,car_type:q.condition,year_range:q.yearMin+"-"+q.yearMax,
    price_range:q.priceMin+"-"+q.priceMax,miles_range:"0-"+q.maxMiles,rows:"24"});
  if(local){params.set("zip",q.zip);params.set("radius",String(Math.min(q.radiusMiles,LIVE_RADIUS_LIMIT)));}
  if(v.powertrain)params.set("powertrain_type",v.powertrain);
  else if(q.fuel==="hybrid")params.set("powertrain_type","HEV,PHEV,MHEV,EREV");
  else if(q.fuel==="electric")params.set("powertrain_type","BEV");
  else if(q.fuel==="gas")params.set("powertrain_type","Combustion");
  return params;
}
export async function searchListings(q: ListingSearchParams) {
  const key=getMarketCheckApiKey();
  if(!key)throw Error("not_configured");
  async function getRows(local:boolean):Promise<RawListing[]>{
    const params=marketcheckParams(q,local);
    params.set("api_key",key!);
    const res=await fetch("https://mc-api.marketcheck.com/v2/search/car/active?"+params,{signal:AbortSignal.timeout(10000),cache:"no-store"});
    if(!res.ok)throw Error(res.status===429?"rate_limited":"unavailable");
    const data=await res.json();
    if(!Array.isArray(data.listings))throw Error("unavailable");
    return data.listings;
  }
  const searchedRadius=Math.min(q.radiusMiles,LIVE_RADIUS_LIMIT);
  const local=await getRows(true);
  const checkedAt=new Date().toISOString();
  const listings=qualifyListings(local,{...q,radiusMiles:searchedRadius});
  let nationwide:ReturnType<typeof nationwidePriceReference>=null;
  if(listings.length<3){
    try {nationwide=nationwidePriceReference(await getRows(false),q);} catch { /* no misleading substitute */ }
  }
  return {checkedAt,examined:local.length,listings,searchedRadius,nationwide};
}
