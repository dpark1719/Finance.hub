export type PrimaryNews={headline:string;source:string;url:string;datetime:number;summary:string;provider?:"sec";filingForm?:string;filingItems?:string};
export type Mover={searchSymbol:string;changePct:number;marketTime:number};
const HOUR=3600;
export function selectMovers(tree:unknown[],now=Date.now()):Mover[]{
 const leaves:Mover[]=[];
 function walk(n:unknown){
  if(!n||typeof n!=="object")return;
  const v=n as Mover&{children?:unknown[]};
  if(Array.isArray(v.children)){v.children.forEach(walk);return;}
  if(typeof v.searchSymbol!=="string"||!/^[A-Z][A-Z0-9.-]{0,8}$/.test(v.searchSymbol)||v.searchSymbol.endsWith(".KS")||!Number.isFinite(v.changePct)||!Number.isFinite(v.marketTime)||v.marketTime*1000>now+60000||now-v.marketTime*1000>4*86400000)return;
  leaves.push(v);
 }
 tree.forEach(walk);
 const latest=Math.max(0,...leaves.map(m=>m.marketTime)),same=leaves.filter(m=>latest-m.marketTime<=8*HOUR);
 const ranked=[...same.filter(v=>v.changePct>0).sort((a,b)=>b.changePct-a.changePct).slice(0,5),...same.filter(v=>v.changePct<0).sort((a,b)=>a.changePct-b.changePct).slice(0,5)];
 return [...new Map(ranked.map(m=>[m.searchSymbol,m])).values()];
}
export type FilingRecent={accessionNumber?:string[];acceptanceDateTime?:string[];primaryDocument?:string[];form?:string[];items?:string[]};
const slug=/^[a-z0-9_.-]{1,170}$/i;
const relevantItems=["1.01","2.01","2.02","5.02","7.01","8.01"];
export function selectFilings(cik:number,recent:FilingRecent,marketTime:number){
 return (recent.accessionNumber??[]).flatMap((accession,i)=>{
  const date=recent.acceptanceDateTime?.[i],primary=recent.primaryDocument?.[i],form=recent.form?.[i],items=(recent.items?.[i]??"").replace(/\s+/g,"");
  const datetime=date?Date.parse(date)/1000:NaN;
  if(!Number.isFinite(datetime)||datetime>marketTime||marketTime-datetime>72*HOUR||!form||!["8-K","6-K","10-Q","10-K"].includes(form)||!primary||!slug.test(primary)||primary==="."||primary===".."||!/^[0-9-]{15,25}$/.test(accession))return [];
  if(form==="8-K"&&!items.split(",").some(x=>relevantItems.includes(x)))return [];
  const base="https://www.sec.gov/Archives/edgar/data/"+cik+"/"+accession.replace(/-/g,"")+"/";
  return [{base,url:base+primary,form,items,datetime}];
 }).sort((a,b)=>b.datetime-a.datetime).slice(0,2);
}
export function exhibitHref(html:string,base:string){
 for(const m of html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)){
  const name=m[1].split("#")[0];
  if(slug.test(name)&&/\.html?$/i.test(name)&&/(?:ex(?:hibit)?[_\-.]?99|99[_\-.]?1)/i.test(name))return base+name;
 }return null;
}
const decode=(s:string)=>s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/,"$1").replace(/&(?:amp|quot|apos|#39|lt|gt|nbsp);/g,m=>({"&amp;":"&","&quot;":'"',"&apos;":"'","&#39;":"'","&lt;":"<","&gt;":">","&nbsp;":" "}[m]??m)).trim();
export function stripHtml(html:string){
 return decode(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<ix:hidden\b[^>]*>[\s\S]*?<\/ix:hidden>/gi," ").replace(/<[^>]*>/g," ")).replace(/\s+/g," ").trim().slice(0,13000);
}
function field(xml:string,tag:string){return decode(xml.match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","i"))?.[1]??"");}
export const ISSUER_FEEDS:Record<string,{source:string;url:string;host:string;path:string}>={
 VST:{source:"Vistra Investor Relations",url:"https://investor.vistracorp.com/news-events/news-releases/rss",host:"investor.vistracorp.com",path:"/news-events/news-releases/detail/"}
};
export function selectIssuerReleases(symbol:string,xml:string,marketTime:number){
 const c=ISSUER_FEEDS[symbol];if(!c)return [];
 return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].flatMap(m=>{
  const url=field(m[1],"link"),headline=field(m[1],"title"),datetime=Date.parse(field(m[1],"pubDate"))/1000;
  try{const u=new URL(url);if(u.protocol!=="https:"||u.hostname!==c.host||u.username||u.password||u.port||!u.pathname.startsWith(c.path))return [];}catch{return [];}
  if(!headline||!Number.isFinite(datetime)||datetime>marketTime||marketTime-datetime>72*HOUR)return [];
  return [{url,headline,datetime,source:c.source,summary:field(m[1],"description")}];
 }).slice(0,3);
}
export function issuerArticle(html:string){
 const content=html.match(/<article\b[^>]*class=["'][^"']*full-news-article[^"']*["'][^>]*>([\s\S]*?)<\/article>/i)?.[1];
 return content?stripHtml(content):"";
}
export function mergePrimary(old:PrimaryNews[],fresh:PrimaryNews[],marketTime:number){
 const map=new Map<string,PrimaryNews>();
 for(const n of [...old,...fresh])if(typeof n.url==="string"&&typeof n.summary==="string"&&n.summary&&Number.isFinite(n.datetime)&&n.datetime<=marketTime&&marketTime-n.datetime<=72*HOUR)map.set(n.url,n);
 return [...map.values()].sort((a,b)=>b.datetime-a.datetime).slice(0,12);
}
