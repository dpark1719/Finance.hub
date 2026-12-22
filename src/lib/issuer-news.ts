import "server-only";
import { freshCache } from "./fresh-cache";
import type { NewsInput } from "./mover-catalyst";

// Independently verified public investor-relations feeds. Extend this registry
// only after verifying an issuer's own website. All other US stocks still use EDGAR.
const FEEDS:Record<string,{source:string;url:string;host:string;path:string}>={
 VST:{source:"Vistra Investor Relations",url:"https://investor.vistracorp.com/news-events/news-releases/rss",host:"investor.vistracorp.com",path:"/news-events/news-releases/detail/"},
};
const decode=(s:string)=>s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/,"$1").replace(/&(?:amp|quot|apos|#39|lt|gt|nbsp);/g,m=>({"&amp;":"&","&quot;":'"',"&apos;":"'","&#39;":"'","&lt;":"<","&gt;":">","&nbsp;":" "}[m]??m)).trim();
function field(xml:string,tag:string){return decode(xml.match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","i"))?.[1]??"")}
function strip(text:string){return decode(text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]*>/g," ").replace(/\s+/g," ")).slice(0,12000)}
async function read(url:string,hostname:string,maxBytes:number){
 const u=new URL(url);
 if(u.protocol!=="https:"||u.hostname!==hostname||u.username||u.password||u.port)throw Error("Unverified investor relations URL");
 const r=await fetch(u,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(4500),headers:{"User-Agent":"FinanceHub/1.0 (public financial research dashboard)","Accept":"application/rss+xml,text/xml,text/html"}});
 if(!r.ok||Number(r.headers.get("content-length"))>maxBytes)throw Error("Issuer feed unavailable");
 const reader=r.body?.getReader();if(!reader)throw Error("Empty issuer feed");
 let bytes=0,text="";const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes)throw Error("Issuer response too large");text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
 return text;
}
const feeds=freshCache(async(symbol:string)=>{
 const config=FEEDS[symbol]; if(!config)return [];
 const xml=await read(config.url,config.host,750000);
 return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].flatMap(m=>{
  const url=field(m[1],"link"),headline=field(m[1],"title"),datetime=Date.parse(field(m[1],"pubDate"))/1000;
  try{const u=new URL(url);if(u.protocol!=="https:"||u.hostname!==config.host||!u.pathname.startsWith(config.path)||!headline||!Number.isFinite(datetime))return [];}catch{return []}
  return [{url,headline,datetime,source:config.source,summary:field(m[1],"description")}];
 }).slice(0,15);
},15*60000,30);
const articles=freshCache(async(url:string)=>{
 const host=new URL(url).hostname;
 if(!Object.values(FEEDS).some(c=>c.host===host&&new URL(url).pathname.startsWith(c.path)))throw Error("Unverified release path");
 const html=await read(url,host,900000);
 const content=html.match(/<article\b[^>]*class=["'][^"']*full-news-article[^"']*["'][^>]*>([\s\S]*?)<\/article>/i)?.[1];
 return content?strip(content):"";
},60*60000,30);
export async function fetchIssuerMoverNews(symbol:string,marketTime:number):Promise<NewsInput[]>{
 const rows=await feeds(symbol);
 const recent=rows.filter(r=>r.datetime<=marketTime&&marketTime-r.datetime<=72*3600).slice(0,3);
 const results=await Promise.allSettled(recent.map(async r=>({...r,summary:(await articles(r.url))||r.summary})));
 return results.flatMap(r=>r.status==="fulfilled"&&r.value.summary?[r.value]:[]);
}
