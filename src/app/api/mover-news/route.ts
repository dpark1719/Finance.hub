import { NextRequest, NextResponse } from "next/server";
import { fetchCompanyNews } from "@/lib/finnhub";
import { fetchYahooTickerNews } from "@/lib/yahoo";
import { freshCache } from "@/lib/fresh-cache";
import { assessCatalyst, type NewsInput } from "@/lib/mover-news";
import { fetchIssuerMoverNews } from "@/lib/issuer-news";
import { fetchSecMoverNews } from "@/lib/sec-mover-news";
import { SP500_LOOKUP, SP500_TICKERS } from "@/lib/sp500-lookup.generated";
import { KOSPI_200_NAMES, KOSPI_200_TICKERS } from "@/lib/kospi-lookup.generated";
export const runtime="nodejs";
export const maxDuration=30;
const allowed=new Set([...SP500_TICKERS,...KOSPI_200_TICKERS]);
// These issuer-owned domains have been independently verified against their official IR sites.
const VERIFIED_IR_DOMAINS:Record<string,string[]>={GM:["gm.com"],VST:["vistracorp.com"]};
const aliases=new Map<string,string[]>();
for(const [alias,ticker] of Object.entries(SP500_LOOKUP)){
 if(alias.replace(/[^a-z0-9]/gi,"")===ticker.replace(/[^a-z0-9]/gi,"").toLowerCase()||alias.length<3)continue;
 aliases.set(ticker,[...(aliases.get(ticker)??[]),alias]);
}
const cached=freshCache(async(symbol:string)=>{
 const sources=await Promise.allSettled([symbol.endsWith(".KS")?Promise.reject("not supported"):fetchCompanyNews(symbol,7),fetchYahooTickerNews(symbol)]);
 const articles:NewsInput[]=sources.flatMap((s,i)=>s.status==="fulfilled"&&Array.isArray(s.value)?s.value.map(n=>({...n,provider:i===0?"finnhub" as const:"yahoo" as const})):[]);
 return {articles,available:sources.some(s=>s.status==="fulfilled")};
},15*60000,120);
export async function GET(req:NextRequest){
 const q=req.nextUrl.searchParams,symbol=q.get("symbol")??"",marketTime=Number(q.get("time")),direction=q.get("direction");
 if(!allowed.has(symbol)||!Number.isFinite(marketTime)||marketTime*1000>Date.now()+60000||Date.now()-marketTime*1000>4*86400000||(direction!=="up"&&direction!=="down"))return NextResponse.json({error:"Invalid mover request"},{status:400});
 try{
  const {articles,available}=await cached(symbol);
  const context={symbol,aliases:aliases.get(symbol)??(KOSPI_200_NAMES[symbol]?[KOSPI_200_NAMES[symbol]]:[]),officialDomains:VERIFIED_IR_DOMAINS[symbol]??[]};
  // Only request official filings when a specific report is found, avoiding
  // unnecessary SEC load for stale/ambiguous news and unsupported Korean tickers.
  const initial=assessCatalyst(articles,marketTime,direction,context);
  const primary=initial.theme&&!symbol.endsWith(".KS")?(await Promise.all([fetchSecMoverNews(symbol,marketTime).catch(()=>[]),fetchIssuerMoverNews(symbol,marketTime).catch(()=>[])])).flat():[];
  const assessment=primary.length?assessCatalyst([...articles,...primary],marketTime,direction,context):initial;
  return NextResponse.json({...assessment,available},{headers:{"Cache-Control":"private, no-store"}});}
 catch{return NextResponse.json({error:"News unavailable"},{status:503});}
}
