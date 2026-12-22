import { NextRequest, NextResponse } from "next/server";
import { fetchCompanyNews } from "@/lib/finnhub";
import { fetchYahooTickerNews } from "@/lib/yahoo";
import { freshCache } from "@/lib/fresh-cache";
import { assessCatalyst, type NewsInput } from "@/lib/mover-news";
import { SP500_TICKERS } from "@/lib/sp500-lookup.generated";
import { KOSPI_200_TICKERS } from "@/lib/kospi-lookup.generated";
export const runtime="nodejs";
export const maxDuration=30;
const allowed=new Set([...SP500_TICKERS,...KOSPI_200_TICKERS]);
const cached=freshCache(async(symbol:string)=>{
 const sources=await Promise.allSettled([symbol.endsWith(".KS")?Promise.reject("not supported"):fetchCompanyNews(symbol,7),fetchYahooTickerNews(symbol)]);
 const articles=sources.flatMap<NewsInput>(s=>s.status==="fulfilled"&&Array.isArray(s.value)?s.value:[]);
 return {articles,available:sources.some(s=>s.status==="fulfilled")};
},15*60000,120);
export async function GET(req:NextRequest){
 const q=req.nextUrl.searchParams,symbol=q.get("symbol")??"",marketTime=Number(q.get("time")),direction=q.get("direction");
 if(!allowed.has(symbol)||!Number.isFinite(marketTime)||marketTime*1000>Date.now()+60000||Date.now()-marketTime*1000>4*86400000||(direction!=="up"&&direction!=="down"))return NextResponse.json({error:"Invalid mover request"},{status:400});
 try{const {articles,available}=await cached(symbol);return NextResponse.json({...assessCatalyst(articles,marketTime,direction),available},{headers:{"Cache-Control":"private, no-store"}});}
 catch{return NextResponse.json({error:"News unavailable"},{status:503});}
}
