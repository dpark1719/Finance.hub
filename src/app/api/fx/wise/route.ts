import {NextRequest,NextResponse} from "next/server";
import {freshCache} from "@/lib/fresh-cache";
import {normalizeWiseQuote,validWiseAmount,wiseCurrency,type WiseCurrency} from "@/lib/wise-quotes";
type Key=[WiseCurrency,WiseCurrency,number];
const cache=freshCache(async(key:string)=>{
 const [from,to,amount]=JSON.parse(key) as Key;
 const r=await fetch("https://api.wise.com/2026Q4/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sourceCurrency:from,targetCurrency:to,sourceAmount:amount}),cache:"no-store",signal:AbortSignal.timeout(9000)});
 const raw=await r.json();
 if(!r.ok){
  if(r.status===422&&raw?.errors?.some((e:{code?:string})=>e.code==="error.route.not.supported"))return {status:"unsupported" as const};
  throw Error("Wise quote unavailable");
 }
 const quote=normalizeWiseQuote(raw,from,to,amount);
 if(!quote)throw Error("Wise returned invalid or expired quote");
 return {status:"ok" as const,quote};
},60000,100);
export async function GET(req:NextRequest){
 const p=req.nextUrl.searchParams,from=p.get("from"),to=p.get("to"),amount=Number(p.get("amount"));
 if(!wiseCurrency(from)||!wiseCurrency(to)||from===to||!validWiseAmount(from,amount))return NextResponse.json({status:"invalid",error:"Choose USD, JPY or KRW and a valid positive amount."},{status:400});
 try{
  const result=await cache(JSON.stringify([from,to,amount]));
  if(result.status==="ok"&&Date.parse(result.quote.expiresAt)<=Date.now())throw Error("Expired");
  return NextResponse.json(result,{headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({status:"unavailable",error:"Wise did not return a usable quote. Refresh or visit Wise's calculator."},{status:503});}
}
