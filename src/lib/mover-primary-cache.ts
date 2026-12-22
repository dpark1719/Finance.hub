import "server-only";
import {createServiceClient,isServiceClientConfigured} from "./supabase/service";
import type {NewsInput} from "./mover-catalyst";

export type PrimaryCacheResult={documents:NewsInput[];checkedAt:string|null;secStatus:string;issuerStatus:string};
const missing:PrimaryCacheResult={documents:[],checkedAt:null,secStatus:"not-checked",issuerStatus:"not-checked"};
export async function getMoverPrimaryCache(symbol:string,marketTime:number):Promise<PrimaryCacheResult>{
 if(!isServiceClientConfigured()||symbol.endsWith(".KS"))return missing;
 const sessionDate=new Date(marketTime*1000).toISOString().slice(0,10);
 try{
  const {data,error}=await createServiceClient().from("catalyst_primary_evidence").select("documents,checked_at,market_time,sec_status,issuer_status").eq("symbol",symbol).eq("session_date",sessionDate).abortSignal(AbortSignal.timeout(3500)).maybeSingle();
  if(error){console.warn("mover-primary-cache",error.code||"query-error");return {...missing,secStatus:"cache-unavailable",issuerStatus:"cache-unavailable"};}
  if(!data||typeof data.market_time!=="number"||Math.abs(data.market_time-marketTime)>8*3600)return missing;
  const documents=Array.isArray(data.documents)?data.documents.filter((n:NewsInput)=>n&&typeof n.datetime==="number"&&n.datetime<=marketTime&&marketTime-n.datetime<=72*3600):[];
  return {documents,checkedAt:typeof data.checked_at==="string"?data.checked_at:null,secStatus:String(data.sec_status??"not-checked"),issuerStatus:String(data.issuer_status??"not-checked")};
 }catch(e){console.warn("mover-primary-cache",e instanceof Error?e.name:"unavailable");return {...missing,secStatus:"cache-unavailable",issuerStatus:"cache-unavailable"};}
}
