import "server-only";
import { freshCache } from "./fresh-cache";
import type { NewsInput } from "./mover-catalyst";

/**
 * Free public EDGAR company submissions + actual filings, not a paid data service.
 * https://www.sec.gov/search-filings/edgar-application-programming-interfaces
 * https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data
 *
 * Optional SEC_EDGAR_USER_AGENT may provide an operator's approved public contact.
 * No user email is inserted. A refusal, timeout or absent filing is not confirmation.
 */
const SEC_AGENT = process.env["SEC_EDGAR_USER_AGENT"]?.trim() || "FinanceHub/1.0 (public financial research dashboard)";
const SUBMISSIONS = "https://data.sec.gov/submissions/";
const ARCHIVES = "https://www.sec.gov/Archives/edgar/data/";
const TICKERS = "https://www.sec.gov/files/company_tickers.json";
const SEC_RATE_GAP_MS = 220;
let nextRequest = 0;
async function secFetch(url:string,limit:number){
 const u=new URL(url);
 if(u.protocol!=="https:"||!["www.sec.gov","data.sec.gov"].includes(u.hostname))throw Error("Invalid SEC URL");
 // Within a process, cap requests to <5/sec; callers should also cache/coalesce.
 const now=Date.now(),at=Math.max(now,nextRequest);nextRequest=at+SEC_RATE_GAP_MS;
 if(at-now>4500)throw Error("SEC queue busy");
 if(at>now)await new Promise(r=>setTimeout(r,at-now));
 const res=await fetch(url,{cache:"no-store",redirect:"error",headers:{"User-Agent":SEC_AGENT,Accept:"application/json,text/html;q=.9,application/xhtml+xml;q=.8"},signal:AbortSignal.timeout(4500)});
 if(!res.ok)throw Error("SEC unavailable: "+res.status);
 const length=Number(res.headers.get("content-length"));
 if(length>limit)throw Error("SEC item too large");
 const reader=res.body?.getReader();
 if(!reader)throw Error("Empty SEC body");
 const decoder=new TextDecoder();
 let bytes=0,text="";
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   bytes+=value.byteLength;if(bytes>limit)throw Error("SEC item too large");
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
 }finally{await reader.cancel().catch(()=>{});}
 return text;
}
type TickerRecord={cik_str?:number;ticker?:string;title?:string};
const tickers=freshCache(async(_key:undefined)=>{
 void _key;
 const json=JSON.parse(await secFetch(TICKERS,2500000)) as Record<string,TickerRecord>;
 return Object.values(json).flatMap(x=>typeof x.cik_str==="number"&&typeof x.ticker==="string"?[{ticker:x.ticker.replace(/[.-]/g,"").toUpperCase(),cik:x.cik_str}]:[]);
},24*60*60*1000,1);
type Recent = {accessionNumber?:string[];acceptanceDateTime?:string[];primaryDocument?:string[];form?:string[];items?:string[]};
const submissions=freshCache(async(cik:number)=>{
 const json=JSON.parse(await secFetch(SUBMISSIONS+"CIK"+String(cik).padStart(10,"0")+".json",3000000)) as {name?:string;filings?:{recent?:Recent}};
 return {name:json.name??"Company",recent:json.filings?.recent??{}};
},30*60*1000,250);
const filingDoc=freshCache(async(url:string)=>secFetch(url,900000),60*60*1000,250);
const slug=/^[a-z0-9_.-]{1,170}$/i;
function stripHtml(html:string) {
 return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<ix:hidden\b[^>]*>[\s\S]*?<\/ix:hidden>/gi," ").replace(/<[^>]*>/g," ").replace(/&(?:nbsp|amp|quot|lt|gt|apos|#39);/g,m=>({"&nbsp;":" ","&amp;":"&","&quot;":"\"","&lt;":"<","&gt;":">","&apos;":"'","&#39;":"'"}[m]??" ")).replace(/\s+/g," ").trim().slice(0,13000);
}
function exhibitHref(html:string,base:string){
 for(const m of html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)){
  const name=m[1].split("#")[0];
  if(!slug.test(name)||!/\.html?$/i.test(name)||!/(?:ex(?:hibit)?[_\-.]?99|99[_\-.]?1)/i.test(name))continue;
  return base+name;
 }
 return null;
}
const relevantItems=["1.01","2.01","2.02","5.02","7.01","8.01"];
export async function fetchSecMoverNews(symbol:string,marketTime:number):Promise<NewsInput[]>{
 if(symbol.endsWith(".KS"))return [];
 const normalized=symbol.replace(/[.-]/g,"").toUpperCase();
 const match=(await tickers(undefined)).find(t=>t.ticker===normalized);
 if(!match)return [];
 const {name,recent}=await submissions(match.cik);
 const rows=(recent.accessionNumber??[]).flatMap((accession,i)=>{
  const date=recent.acceptanceDateTime?.[i],primary=recent.primaryDocument?.[i],form=recent.form?.[i],items=(recent.items?.[i]??"").replace(/\s+/g,"");
  const datetime=date?Date.parse(date)/1000:NaN;
  if(!Number.isFinite(datetime)||datetime>marketTime||marketTime-datetime>72*3600||!form||!["8-K","6-K","10-Q","10-K"].includes(form)||!primary||!slug.test(primary)||!/^[0-9-]{15,25}$/.test(accession))return [];
  // Relevant current event disclosures; don't treat every securities form as news.
  if(form==="8-K"&&!items.split(",").some(x=>relevantItems.includes(x)))return [];
  const base=ARCHIVES+match.cik+"/"+accession.replace(/-/g,"")+"/";
  return [{base,url:base+primary,form,items,datetime}];
 }).sort((a,b)=>b.datetime-a.datetime).slice(0,2);
 const findings=await Promise.allSettled(rows.map(async r=>{
  const html=await filingDoc(r.url);
  const summary=stripHtml(html);
  if(!summary)return [];
  const result:NewsInput[]=[{headline:`${name} · SEC Form ${r.form}`,summary,source:"SEC EDGAR",url:r.url,datetime:r.datetime,provider:"sec",filingForm:r.form,filingItems:r.items}];
  const exhibit=exhibitHref(html,r.base);
  if(exhibit){
   try{
    const text=stripHtml(await filingDoc(exhibit));
    if(text)result.push({headline:`${name} · SEC Form ${r.form} press-release exhibit`,summary:text,source:"SEC EDGAR",url:exhibit,datetime:r.datetime,provider:"sec",filingForm:r.form,filingItems:r.items});
   }catch{/* Primary filing remains usable; unavailable exhibit doesn't prove anything. */}
  }
  return result;
 }));
 return findings.flatMap(s=>s.status==="fulfilled"?s.value:[]);
}
