import {selectMovers,selectFilings,exhibitHref,stripHtml,ISSUER_FEEDS,selectIssuerReleases,issuerArticle,mergePrimary,type PrimaryNews,type FilingRecent} from "../_shared/catalyst-source.ts";
const encoder=new TextEncoder();
async function equal(a:string,b:string){
 const x=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(a))),y=new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(b)));
 let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;
}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const UA=Deno.env.get("SEC_EDGAR_USER_AGENT")?.trim()||"FinanceHub/1.0 (public financial research dashboard)";
const SITE="https://financehub-delta.vercel.app";
const BASE=Deno.env.get("SUPABASE_URL")??"";
const ROLE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
class SourceError extends Error{
 constructor(readonly phase:string,readonly status:number|null,readonly retryAfter:number, message:string){super(message);}
}
function statusOf(e:unknown){return e instanceof SourceError?e.status!==null?`http-${e.status}`:e.message:e instanceof Error?e.name:"error";}
async function read(url:string,host:string,limit:number,phase:string,agent=UA){
 const u=new URL(url);if(u.protocol!=="https:"||u.hostname!==host||u.username||u.password||u.port)throw new SourceError(phase,null,0,"invalid-url");
 const start=Date.now();
 try{
  const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(5000),headers:{"user-agent":agent,accept:"application/json,application/rss+xml,text/html"}});
  if(!r.ok){const retry=r.headers.get("retry-after")??"";const seconds=/^\d+$/.test(retry)?Number(retry):Math.max(0,(Date.parse(retry)-Date.now())/1000)||0;await r.body?.cancel();throw new SourceError(phase,r.status,seconds,`http-${r.status}`);}
  if(Number(r.headers.get("content-length"))>limit){await r.body?.cancel();throw new SourceError(phase,null,0,"response-too-large");}
  const reader=r.body?.getReader();if(!reader)throw new SourceError(phase,null,0,"empty-body");
  let bytes=0,text="";const decoder=new TextDecoder();
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit)throw new SourceError(phase,null,0,"response-too-large");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
  finally{await reader.cancel().catch(()=>{});}
  console.log(JSON.stringify({event:"primary-source",phase,host,status:r.status,ms:Date.now()-start}));return text;
 }catch(e){
  const err=e instanceof SourceError?e:new SourceError(phase,null,0,e instanceof Error?e.name:"fetch-error");
  console.warn(JSON.stringify({event:"primary-source",phase,host,status:err.status,error:err.message,ms:Date.now()-start}));throw err;
 }
}
async function db(path:string,method="GET",body?:unknown,prefer?:string){
 const response=await fetch(BASE+"/rest/v1/"+path,{method,signal:AbortSignal.timeout(8000),headers:{Authorization:"Bearer "+ROLE,apikey:ROLE,"content-type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!response.ok){await response.body?.cancel();throw Error("database-"+response.status);}
 const text=await response.text();return text?JSON.parse(text):null;
}
async function probe(){
 const urls=[["issuer","https://investor.vistracorp.com/news-events/news-releases/rss","investor.vistracorp.com"],["secSubmissions","https://data.sec.gov/submissions/CIK0001692819.json","data.sec.gov"],["secArchive","https://www.sec.gov/Archives/edgar/data/1692819/000114036126048913/ef20088225_8k.htm","www.sec.gov"]];
 const result:Record<string,unknown>={};
 for(const [phase,url,host] of urls){
  try{await read(url,host,3000000,phase,phase==="issuer"?"FinanceHub/1.0":UA);result[phase]="ok";}
  catch(e){result[phase]=statusOf(e);if(host.endsWith("sec.gov")&&e instanceof SourceError&&[403,429].includes(e.status??0))break;}
  await pause(650);
 }
 return result;
}
async function refresh(){
 if(!BASE||!ROLE)throw Error("Database credentials unavailable");
 const claimed=await db("rpc/claim_catalyst_refresh","POST",{});
 if(claimed!==true)return {status:"already-running"};
 const started=Date.now(),outcomes:{symbol:string;sec:string;issuer:string;documents:number}[]=[];
 let final:Record<string,unknown>={status:"error"},secPausedUntil=0;
 let map=new Map<string,number>(),mapError="";
 const control=await db("catalyst_refresh_control?id=eq.1&select=sec_pause_until");
 secPausedUntil=Date.parse(control?.[0]?.sec_pause_until??"")||0;
 const secRead=async(url:string,host:string,limit:number,phase:string)=>{
  if(Date.now()<secPausedUntil)throw new SourceError(phase,null,0,"sec-backoff");
  if(Date.now()-started>105000)throw new SourceError(phase,null,0,"worker-budget");
  // Single database lease + strictly sequential requests: <2 requests/second globally.
  await pause(650);
  try{return await read(url,host,limit,phase);}
  catch(e){if(e instanceof SourceError&&[403,429].includes(e.status??0)){secPausedUntil=Date.now()+Math.max(60*60*1000,e.retryAfter*1000);await db("catalyst_refresh_control?id=eq.1","PATCH",{sec_pause_until:new Date(secPausedUntil).toISOString()}).catch(()=>{});}throw e;}
 };
 try{
  const quote=JSON.parse(await read(SITE+"/api/sp500-heatmap?range=1d","financehub-delta.vercel.app",3000000,"market-movers","FinanceHub/1.0"));
  const movers=selectMovers(Array.isArray(quote.tree)?quote.tree:[]);
  if(!movers.length){final={status:"no-current-movers"};return final;}
  // SEC mapping comes once per refresh, never per visitor or per ticker.
  try{
   const raw=JSON.parse(await secRead("https://www.sec.gov/files/company_tickers.json","www.sec.gov",3000000,"sec-ticker-map")) as Record<string,{ticker?:string;cik_str?:number}>;
   map=new Map(Object.values(raw).flatMap(x=>typeof x.ticker==="string"&&Number.isInteger(x.cik_str)?[[x.ticker.replace(/[.-]/g,"").toUpperCase(),x.cik_str!] as const]:[]));
   if(!map.size)throw Error("empty-sec-ticker-map");
  }catch(e){mapError=statusOf(e);}
  for(const m of movers){
   if(Date.now()-started>110000)break;
   const symbol=m.searchSymbol,sessionDate=new Date(m.marketTime*1000).toISOString().slice(0,10);
   const previous=(await db("catalyst_primary_evidence?symbol=eq."+encodeURIComponent(symbol)+"&session_date=eq."+sessionDate+"&select=documents,checked_at,market_time,sec_status,issuer_status"))?.[0];
   // Keep successful recent cache reads; avoid repeated requests for an unchanged market snapshot.
   if(previous&&previous.market_time===m.marketTime&&Date.now()-Date.parse(previous.checked_at)<25*60000&&previous.sec_status==="ok"){
    outcomes.push({symbol,sec:"cached",issuer:previous.issuer_status,documents:previous.documents?.length??0});continue;
   }
   const fresh:PrimaryNews[]=[];let sec=mapError||"not-indexed",issuer="not-configured";
   const cik=map.get(symbol.replace(/[.-]/g,"").toUpperCase());
   if(cik&&Date.now()>=secPausedUntil){
    try{
     const submitted=JSON.parse(await secRead("https://data.sec.gov/submissions/CIK"+String(cik).padStart(10,"0")+".json","data.sec.gov",3500000,"sec-submissions")) as {name?:string;filings?:{recent?:FilingRecent}};
     const rows=selectFilings(cik,submitted.filings?.recent??{},m.marketTime);sec="ok";
     for(const r of rows){
      try{
       const html=await secRead(r.url,"www.sec.gov",1000000,"sec-filing"),summary=stripHtml(html);
       if(summary)fresh.push({source:"SEC EDGAR",headline:`${submitted.name??symbol} · SEC Form ${r.form}`,url:r.url,datetime:r.datetime,summary,provider:"sec",filingForm:r.form,filingItems:r.items});
       const exhibit=exhibitHref(html,r.base);
       if(exhibit){
        try{const summary=stripHtml(await secRead(exhibit,"www.sec.gov",1000000,"sec-exhibit"));if(summary)fresh.push({source:"SEC EDGAR",headline:`${submitted.name??symbol} · SEC Form ${r.form} press-release exhibit`,url:exhibit,datetime:r.datetime,summary,provider:"sec",filingForm:r.form,filingItems:r.items});}
        catch(e){sec=statusOf(e);}
       }
      }catch(e){sec=statusOf(e);}
      if(Date.now()<secPausedUntil)break;
     }
    }catch(e){sec=statusOf(e);}
   }else if(Date.now()<secPausedUntil)sec="sec-backoff";
   const feed=ISSUER_FEEDS[symbol];
   if(feed){
    try{
     const xml=await read(feed.url,feed.host,750000,"issuer-feed","FinanceHub/1.0");issuer="ok";
     for(const r of selectIssuerReleases(symbol,xml,m.marketTime)){
      try{const html=await read(r.url,feed.host,1000000,"issuer-release","FinanceHub/1.0");const summary=issuerArticle(html)||r.summary;if(summary)fresh.push({...r,summary});}
      catch(e){issuer=statusOf(e);}
     }
    }catch(e){issuer=statusOf(e);}
   }
   const docs=mergePrimary(Array.isArray(previous?.documents)?previous.documents:[],fresh,m.marketTime);
   await db("catalyst_primary_evidence?on_conflict=symbol,session_date","POST",{symbol,session_date:sessionDate,market_time:m.marketTime,checked_at:new Date().toISOString(),documents:docs,sec_status:sec,issuer_status:issuer},"resolution=merge-duplicates,return=minimal");
   outcomes.push({symbol,sec,issuer,documents:docs.length});
  }
  // Retain seven days of only public-document evidence; old sessions are never used to assess current moves.
  await db("catalyst_primary_evidence?session_date=lt."+new Date(Date.now()-7*86400000).toISOString().slice(0,10),"DELETE").catch(()=>{});
  final={status:outcomes.length===movers.length?"complete":"partial",movers:movers.length,processed:outcomes.length,outcomes};return final;
 }catch(e){final={status:"error",error:statusOf(e),outcomes};return final;}
 finally{
  await db("catalyst_refresh_control?id=eq.1","PATCH",{lease_until:new Date().toISOString(),last_finished:new Date().toISOString(),last_result:final,...(secPausedUntil>Date.now()?{sec_pause_until:new Date(secPausedUntil).toISOString()}: {})}).catch(()=>{});
  console.log(JSON.stringify({event:"catalyst-refresh",...final}));
 }
}
Deno.serve(async req=>{
 const secret=Deno.env.get("EVIDENCE_CRON_TOKEN")??"";
 if(req.method!=="POST"||!secret||!(await equal(req.headers.get("x-evidence-token")??"",secret)))return json({error:"Unauthorized"},401);
 const payload=await req.json().catch(()=>({}));
 if(payload.mode==="probe")return json(await probe());
 try{const result=await refresh();return json(result,result.status==="error"?503:200);}
 catch(e){console.warn(JSON.stringify({event:"refresh-failed",error:statusOf(e)}));return json({error:"refresh-unavailable"},503);}
});
