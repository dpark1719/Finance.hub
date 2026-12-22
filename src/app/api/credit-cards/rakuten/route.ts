import {NextResponse} from "next/server";
import {freshCache} from "@/lib/fresh-cache";
import {parseRakutenCardOffers,RAKUTEN_CARD_SOURCE} from "@/lib/rakuten-card-offers";
const current=freshCache(async()=>{
 const r=await fetch(RAKUTEN_CARD_SOURCE,{cache:"no-store",headers:{"User-Agent":"Mozilla/5.0","Accept":"text/html"},signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("Portal unavailable");
 const raw=await r.text();
 if(raw.length>5_000_000)throw Error("Unexpected portal response");
 const offers=parseRakutenCardOffers(raw);
 if(!offers.length)throw Error("No recognized offers");
 return {offers,checkedAt:new Date().toISOString()};
},5*60000,1);
export async function GET(){
 try{return NextResponse.json(await current("rakuten-card-offers"),{headers:{"Cache-Control":"private, no-store"}});}
 catch{return NextResponse.json({error:"Current public listing could not be verified."},{status:503});}
}
