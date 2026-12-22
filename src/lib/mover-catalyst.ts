/** Deterministic, conservative catalyst matching (no AI inference, no article-page scraping). */
export type NewsInput = {
  headline?: string; source?: string; url?: string; datetime?: number;
  summary?: string; provider?: "finnhub"|"yahoo"|"sec"; relatedTickers?: string[];
  filingForm?: string; filingItems?: string;
};
export type CatalystNews = {
  headline: string; source: string; url: string; datetime: number;
  summary?: string; evidenceType?: "report"|"company-announcement"|"sec-filing";
};
export type EvidenceLevel = "confirmed-event"|"corroborated-reporting"|"single-source"|"insufficient";
export type CatalystContext = { symbol: string; aliases: string[]; officialDomains?: string[] };
type EventKind =
  | "earnings-release"|"earnings-forecast-up"|"earnings-forecast-down"|"earnings-forecast"
  | "guidance-up"|"guidance-down"|"guidance"|"rating-up"|"rating-down"|"target-up"|"target-down"|"rating"
  | "acquisition"|"contract"|"product"|"regulatory-approval"|"regulatory-action"|"legal"
  | "dividend"|"buyback"|"offering"|"executive"|"index-rebalance"|"macro";
type Event = { kind: EventKind; cause: string; text: string; entities: Set<string>; values: Set<string>; terms: Set<string>; periods: Set<string> };
type Claim = { article: CatalystNews; publisher: string; event: Event };
type Primary = { article: CatalystNews; event: Event };
const hrs = 3600;
const labels: Record<EventKind,string> = {
  "earnings-release":"Earnings or financial results",
  "earnings-forecast-up":"Higher analyst earnings forecast",
  "earnings-forecast-down":"Lower analyst earnings forecast",
  "earnings-forecast":"Analyst earnings forecast",
  "guidance-up":"Raised company guidance","guidance-down":"Reduced company guidance","guidance":"Company guidance",
  "rating-up":"Analyst upgrade","rating-down":"Analyst downgrade","target-up":"Higher analyst price target","target-down":"Lower analyst price target","rating":"Analyst rating or target",
  "acquisition":"Merger or acquisition","contract":"Contract or partnership","product":"Product announcement",
  "regulatory-approval":"Regulatory approval","regulatory-action":"Regulatory action","legal":"Legal development",
  "dividend":"Dividend announcement","buyback":"Share repurchase","offering":"Financing or offering","executive":"Leadership change","index-rebalance":"Index inclusion or rebalance","macro":"Sector or macroeconomic news",
};
const stop = new Set(("a an the for at in to from of and or on is was were be by with as after that this its his her their has have had shares stock price market stocks company announces announced announcing said says reported report reporting reports news today monday tuesday wednesday thursday friday saturday sunday amid following gains gain gained rise rises rose rallies rally jumped jumps jump surges surge surged soars climb climbs climbed slips slid slides slide falls fell drop drops dropped sank sinks plunges plunge slumps slump higher lower up down deal deals agreement agreements contract contracts partnership partnerships acquisition acquires acquire acquired acquiring purchase purchasing merger earnings eps revenue revenues profit profits quarterly quarter results financial fiscal guidance outlook forecast forecasts expectations expectation analysts analyst rating ratings target targets raised raises raise raising cut cuts lowers lowered lower upgraded upgrade upgrades downgraded downgrade downgrades business new release press corp corporation inc incorporated limited ltd group holdings international plc llc co us united states sec billion million mn bn percent percent q1 q2 q3 q4 year annual full first second third fourth management investors investment power energy firm firms sector sign signs signing signed enter entered entering definitive material long term terms announce announcement announcing datacenter data center centers centres nuclear electricity electric generation supply supplier suppliers service services customer customers capacity purchase purchases agreement agreements multi multiple opens opening planned plans planned wins win awarded awards year years update updates updated launch launches product products top record growth strong weak big largest major expansion expansion plans").split(" "));
const publisherAliases: Array<[RegExp,string]> = [
  [/\b(?:thomson\s+)?reuters\b/i,"Reuters"],
  [/\bassociated press\b|^ap(?: news)?$/i,"Associated Press"],
  [/\bbloomberg\b/i,"Bloomberg"],
  [/\b(?:dow jones|wall street journal|wsj|barron'?s|marketwatch)\b/i,"Dow Jones"],
  [/\bcnbc\b/i,"CNBC"],[/\b(?:financial times|ft\.com)\b/i,"Financial Times"],
  [/\bbenzinga\b/i,"Benzinga"],[/\bzacks\b/i,"Zacks"],[/\bmotley fool\b/i,"The Motley Fool"],
  [/\binvestor'?s business daily\b/i,"Investor's Business Daily"],
  [/\bseeking alpha\b/i,"Seeking Alpha"],[/\binvesting\.com\b/i,"Investing.com"],
  [/\bthestreet\b|\bthe street\b/i,"TheStreet"],[/\b(?:yahoo finance|yahoo news|yahoo\.com)\b/i,"Yahoo"],
  [/\b(?:business wire|businesswire)\b/i,"Business Wire"],[/\b(?:pr newswire|prnewswire)\b/i,"PR Newswire"],
  [/\b(?:globe newswire|globenewswire)\b/i,"GlobeNewswire"],[/\baccesswire\b|\baccess newswire\b/i,"Access Newswire"],
  [/\b(?:mt newswires|mt newswire)\b/i,"MT Newswires"],[/\b(?:tipranks)\b/i,"TipRanks"],[/\b(?:gurufocus)\b/i,"GuruFocus"],
];
const wireNames = new Set(["Business Wire","PR Newswire","GlobeNewswire","Access Newswire"]);
const movement = {
  up:/\b(?:rises?|rose|rall(?:y|ies|ied)|jump(?:s|ed|ing)?|surg(?:e|es|ed|ing)|gain(?:s|ed|ing)?|soar(?:s|ed|ing)?|climb(?:s|ed|ing)?|advance(?:s|d)?|rebound(?:s|ed)?|higher)\b/i,
  down:/\b(?:falls?|fell|drop(?:s|ped|ping)?|slump(?:s|ed)?|sink(?:s|ing)?|sank|plung(?:e|es|ed|ing)|declin(?:e|es|ed|ing)|tumble(?:s|d)?|slide(?:s)?|slid|slip(?:s|ped)?|lower)\b/i,
};
const causePattern = /\b(?:after|following|as|on (?:news|reports) (?:of|that)|amid|because(?: of)?|due to|driven by|thanks to|on|upon)\b\s*/gi;
const rise = /\b(?:rais(?:e|es|ed|ing)|hik(?:e|es|ed)|lift(?:s|ed)?|boost(?:s|ed)?|increas(?:e|es|ed|ing)|higher|upward|improv(?:e|es|ed)|jump(?:s|ed)?|grow(?:s|th)?|rise(?:s)?)\b/i;
const fall = /\b(?:cut(?:s|ting)?|lower(?:s|ed|ing)?|reduc(?:e|es|ed|ing)|slash(?:es|ed)?|decreas(?:e|es|ed)|weaker|downward)\b/i;
const analyst = /\b(?:analysts?|brokerage|equity research|wall street|rating|price target|analyst estimates?|analyst projections?)\b|\b(?:Goldman Sachs|Morgan Stanley|JPMorgan|J\.P\. Morgan|Citi|UBS|Barclays|Wells Fargo|Jefferies|Baird|Deutsche Bank|Bank of America|Wedbush|Mizuho|Evercore|Bernstein|RBC|TD Cowen|Piper Sandler)\b/i;
const future = /\b(?:expected|expects?|forecast(?:s|ed)?|estimat(?:e|es|ed)|project(?:s|ed|ions?)|predict(?:s|ed|ions?)|preview|upcoming|next week|to report|ahead of|anticipat(?:e|es|ed)|sees?|envisions?)\b/i;
const results = /\b(?:earnings|quarterly results|financial results|results of operations|revenue|eps|net income|profit|sales)\b/i;
const actual = /\b(?:beat|beats|beating|miss|misses|missed|reports?|reported|reporting|releases?|released|posts?|posted|announces?|announced|publishes?|published|unveils?|unveiled|results)\b/i;
function clean(s: string, cap=16_000) {
 return s.replace(/<[^>]*>/g," ").replace(/&(?:nbsp|amp|quot|lt|gt|apos|#39);/g,m=>({"&nbsp;":" ","&amp;":"&","&quot;":"\"","&lt;":"<","&gt;":">","&apos;":"'","&#39;":"'"}[m]??" ")).replace(/\s+/g," ").trim().slice(0,cap);
}
const tokens=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().split(/\s+/).filter(Boolean);
const norm=(s:string)=>tokens(s).join(" ");
const contains=(s:Set<string>,other:Set<string>)=>[...s].some(v=>other.has(v));
function intersection(s:Set<string>,other:Set<string>){return [...s].filter(v=>other.has(v)).length}
function similar(a:string,b:string){
 const x=new Set(tokens(a).filter(w=>w.length>2)),y=new Set(tokens(b).filter(w=>w.length>2));
 if(!x.size||!y.size)return false;
 const overlap=intersection(x,y), union=x.size+y.size-overlap;
 return overlap>=4&&(overlap/union>=.75||overlap/Math.min(x.size,y.size)>=.9);
}
function sourceFor(s:string){return publisherAliases.find(([p])=>p.test(s))?.[1]??null}
function host(url:string){return new URL(url).hostname.toLowerCase().replace(/^www\./,"")}
function publisher(n:CatalystNews, context?:CatalystContext){
 const recognized=sourceFor(n.source);
 const marker=(n.summary??"").slice(0,220).match(/(?:^|[—–(])\s*(?:by\s+)?(Reuters|Associated Press|AP News|Bloomberg|Dow Jones|Business Wire|PR Newswire|GlobeNewswire|MT Newswires|Benzinga)\b/i);
 return marker?sourceFor(marker[1])??marker[1]:recognized??(context?host(n.url):norm(n.source));
}
function urlKey(url:string){
 const u=new URL(url);u.hash="";
 for(const key of [...u.searchParams.keys()])if(/^(utm_|guccounter|soc_src|soc_trk|ref$|source$)/i.test(key))u.searchParams.delete(key);
 return u.toString();
}
function duplicate(a:CatalystNews,b:CatalystNews){
 return urlKey(a.url)===urlKey(b.url)||norm(a.headline)===norm(b.headline)||similar(a.headline,b.headline)||
  (!!a.summary&&!!b.summary&&Math.min(a.summary.length,b.summary.length)>100&&similar(a.summary,b.summary));
}
function companyMention(text:string,c?:CatalystContext){
 if(!c)return true;
 const lower=" "+norm(text)+" ";
 if(c.aliases.some(a=>norm(a).length>=3&&lower.includes(" "+norm(a)+" ")))return true;
 const ticker=c.symbol.replace(/\.KS$/,"");
 return ticker.length>=2&&new RegExp(`(^|[^A-Za-z0-9])(?:\\$|${""})${ticker.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&")}($|[^A-Za-z0-9])`).test(text);
}
function classify(text:string):EventKind|null{
 const up=rise.test(text),down=fall.test(text);
 // Forecasts and recommendations are not earnings releases; company's own outlook is distinguished from analyst expectations.
 if(/\b(?:upgrad(?:e|es|ed)|buy rating|overweight rating|outperform rating)\b/i.test(text))return "rating-up";
 if(/\b(?:downgrad(?:e|es|ed)|sell rating|underweight rating|underperform rating)\b/i.test(text))return "rating-down";
 if(/\bprice target\b/i.test(text))return up&&!down?"target-up":down&&!up?"target-down":"rating";
 // A reported beat/miss versus analyst estimates is an actual result, not a new analyst forecast.
 const resultVsEstimates=results.test(text)&&/\b(?:beat|beats|beating|miss|misses|missed|tops|topped|exceed(?:ed|s)?|fell short)\b/i.test(text)&&/\b(?:estimate[s]?|expectation[s]?|forecast[s]?|consensus)\b/i.test(text)&&!/\b(?:expected to|forecast to|analysts? (?:expect|predict|project))\b/i.test(text);
 if(resultVsEstimates)return "earnings-release";
 if(analyst.test(text)&&future.test(text)&&results.test(text))return up&&!down?"earnings-forecast-up":down&&!up?"earnings-forecast-down":"earnings-forecast";
 if(/\b(?:guidance|outlook)\b/i.test(text)&&!analyst.test(text))return up&&!down?"guidance-up":down&&!up?"guidance-down":"guidance";
 if(future.test(text)&&results.test(text)&&!actual.test(text))return "earnings-forecast";
 if(results.test(text)&&actual.test(text)&&!/\b(?:ahead of|to report|earnings preview|earnings (?:forecast|estimate|expectation)|forecast(?:ed)? earnings|expected to report)\b/i.test(text))return "earnings-release";
 if(/\b(?:nasdaq[- ]100|s&p ?500|russell ?(?:1000|2000)|dow jones industrial average|kospi ?200)\b/i.test(text)&&/\b(?:join(?:s|ed|ing)?|added|addition|inclusion|included|rebalanc\w+|remov\w+|enter\w+)\b/i.test(text))return "index-rebalance";
 if(/\b(?:merger|takeover|buyout|acquisition|acquire[sd]?|acquiring|acquisitions|to buy|to sell (?:its|the)|asset sale)\b/i.test(text))return "acquisition";
 if(/\b(?:contracts?|partnerships?|purchase agreements?|supply agreements?|commercial agreements?|power deals?|data center deals?|deal with|deal worth|deal to|signed a deal|signs a deal|signs? an agreement|awarded? (?:a|the) contract|orders? from)\b/i.test(text))return "contract";
 if(/\b(?:nuclear|power plant)\b/i.test(text)&&/\b(?:feasibility|studying|proposed|project|development|advanced reactor)\b/i.test(text)&&/\b(?:agreement|partner|amazon|x-energy|contract|deal|could go to)\b/i.test(text))return "contract";
 if(/\b(?:product launch|launches? (?:a|its|new)|launch(?:ed|ing)? (?:a|its|new)|unveil(?:s|ed)? (?:a|its|new)|roll(?:s|ed)? out|new product)\b/i.test(text))return "product";
 if(/\b(?:approval|approved|cleared|clearance|greenlight|greenlit)\b/i.test(text)&&/\b(?:fda|regulat\w+|antitrust|government|commission|agency|court)\b/i.test(text))return "regulatory-approval";
 if(/\b(?:lawsuit|settlement|litigation|court ruling|verdict|legal claim|sued)\b/i.test(text))return "legal";
 if(/\b(?:investigation|probe|ban|sanction|fine(?:d)?|regulatory action|antitrust challenge)\b/i.test(text))return "regulatory-action";
 if(/\bdividend\b/i.test(text))return "dividend";
 if(/\b(?:buyback|share repurchase)\b/i.test(text))return "buyback";
 if(/\b(?:capital raise|stock offering|share offering|debt offering|debt refinancing|bond offering|notes offering|financing)\b/i.test(text))return "offering";
 if(/\b(?:ceo|cfo|chief executive|chief financial officer|management shakeup)\b/i.test(text)&&/\b(?:appoint|resign|retire|step down|departure|replace|new)\w*\b/i.test(text))return "executive";
 if(/\b(?:tariffs?|interest rates?|inflation|oil prices?|federal reserve|fed|jobs report|sector rally|sector selloff)\b/i.test(text))return "macro";
 return null;
}
function signature(kind:EventKind,cause:string,context?:CatalystContext,extra=""):Event{
 const text=cause+" "+extra;
 const aliasWords=new Set((context?.aliases??[]).flatMap(tokens).concat(tokens(context?.symbol??"")));
 const terms=new Set(tokens(text).filter(w=>w.length>=4&&!stop.has(w)&&!aliasWords.has(w)&&!/^[\d]+$/.test(w)));
 const entities=new Set((text.match(/\b(?:[A-Z][a-z]+[A-Za-z]*|[A-Z]{2,8})\b/g)??[]).map(w=>w.toLowerCase()).filter(w=>w.length>=3&&!aliasWords.has(w)&&!stop.has(w)&&!["fda","ceo","cfo","usd","eps","ai","nyse","nasdaq","yoy","today","report","wall","street"].includes(w)));
 const values=new Set((text.match(/(?:\$\s?\d[\d,.]*(?:\s?(?:billion|million|trillion|bn|mn|[bmk]))?|\b\d+(?:\.\d+)?\s?(?:gw|mw|gigawatts?|megawatts?|%|percent|years?))/gi)??[]).map(v=>v.toLowerCase().replace(/[\s,]+/g,"").replace(/billion|bn/g,"b").replace(/million|mn/g,"m").replace(/gigawatts?/g,"gw").replace(/megawatts?/g,"mw").replace(/percent/g,"%")));
 const periods=new Set((text.match(/\b(?:q[1-4]|(?:first|second|third|fourth)[ -]quarter|fy\s?20\d{2}|20\d{2}\s?(?:fiscal )?year)\b/gi)??[]).map(v=>v.toLowerCase().replace(/first[ -]quarter/g,"q1").replace(/second[ -]quarter/g,"q2").replace(/third[ -]quarter/g,"q3").replace(/fourth[ -]quarter/g,"q4").replace(/\s+/g,"")));
 return {kind,cause,text,entities,values,terms,periods};
}
function sentences(s:string){return s.split(/(?<=[.!?])\s+(?=[A-Z0-9])|\n{1,}/).filter(Boolean)}
function clause(article:CatalystNews,direction:"up"|"down",context?:CatalystContext):Event|null{
 const candidates=[article.headline,...sentences(article.summary??"").slice(0,5)];
 for(const sentence of candidates){
  const causes=[...sentence.matchAll(causePattern)];
  for(const cause of causes){
   const before=sentence.slice(0,cause.index).trim(), tail=sentence.slice((cause.index??0)+cause[0].length).trim();
   if(!before||!movement[direction].test(before)||movement[direction==="up"?"down":"up"].test(before))continue;
   // The subject of the move, not just a company in the causal tail, must be the tracked ticker.
   const hasCompany=companyMention(before,context);
   const generic=/^(?:why\s+(?:are\s+)?)?(?:the\s+)?(?:company'?s\s+)?(?:shares?|stock)\b/i.test(before);
   if(!hasCompany&&!(generic&&companyMention((article.summary??"").slice(0,300),context)))continue;
   if(!/\b(?:shares?|stock|share price|trading|ticker)\b/i.test(before)&&!hasCompany)continue;
   if(/\b(?:price target|analyst target|earnings forecast|revenue forecast|eps forecast)\b/i.test(before)&&!/\b(?:shares?|stock)\b/i.test(before))continue;
   if(/^on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(cause[0]+tail)&&causes.some(c=>(c.index??0)>(cause.index??0)))continue;
   const specific=tail.split(/\s*[;|]\s*|\s+[—–]\s+|,?\s+(?:yet|whereas|while|but)\s+/i)[0].slice(0,380);
   const kind=classify(specific);
   if(!kind)continue;
   const relevantSummary=sentences(article.summary??"").filter(s=>classify(s)===kind).slice(0,2).join(" ");
   return signature(kind,specific,context,relevantSummary);
  }
 }
 return null;
}
function compatible(a:Event,b:Event,primary=false){
 if(a.kind!==b.kind)return false;
 if(a.periods.size&&b.periods.size&&!contains(a.periods,b.periods))return false;
 const sharedEntity=contains(a.entities,b.entities),sharedNumber=contains(a.values,b.values),sharedTerms=intersection(a.terms,b.terms);
 // One actual reporting/earnings release per issuer in the short current window, unlike analyst forecasts.
 if(a.kind==="earnings-release"){
  if(!primary&&/\b(?:beat|beats|beating|better than expected)\b/i.test(a.text)&&/\b(?:miss|misses|missed|worse than expected)\b/i.test(b.text))return false;
  if(!primary&&/\b(?:beat|beats|beating|better than expected)\b/i.test(b.text)&&/\b(?:miss|misses|missed|worse than expected)\b/i.test(a.text))return false;
  return true;
 }
 if(a.kind==="guidance-up"||a.kind==="guidance-down"||a.kind==="guidance"){
  return sharedNumber||sharedEntity||sharedTerms>=2||contains(a.periods,b.periods);
 }
 if(a.kind==="rating"||a.kind.startsWith("target-")||a.kind.startsWith("rating-")||a.kind.startsWith("earnings-forecast")){
  return sharedEntity&&(sharedNumber||sharedTerms>=1||a.kind!=="rating")||sharedNumber&&sharedTerms>=2;
 }
 // Distinct events require an entity, a numerical identifier, or several uncommon shared details.
 if(a.entities.size&&b.entities.size&&!sharedEntity&&!sharedNumber)return false;
 if(a.kind==="contract"||a.kind==="acquisition")return sharedEntity||sharedNumber&&sharedTerms>=1;
 return sharedEntity||sharedNumber&&sharedTerms>=1||sharedTerms>=3;
}
function primaryArticle(n:NewsInput,article:CatalystNews,context?:CatalystContext):CatalystNews["evidenceType"] {
 if(n.provider==="sec"&&host(article.url)==="sec.gov")return "sec-filing";
 const source=sourceFor(article.source),domain=host(article.url);
 const officialWire=wireNames.has(source??"")&&/^(?:[a-z0-9-]+\.)*(?:businesswire\.com|prnewswire\.com|globenewswire\.com|accessnewswire\.com|accesswire\.com)$/.test(domain);
 const officialDomain=context?.officialDomains?.some(d=>domain===d||domain.endsWith("."+d))??false;
 const issuerText=companyMention(article.headline,context)&&(officialDomain||companyMention((article.summary??"").slice(0,500),context));
 const announcement=/\b(?:announced|announces|reported|reports|entered into|signed|has entered|will acquire|agreed to acquire)\b/i.test(article.headline+" "+(article.summary??"").slice(0,450));
 if(context&&(officialWire||officialDomain)&&issuerText&&announcement)return "company-announcement";
 return "report";
}
function primaryEvents(n:NewsInput,a:CatalystNews,context?:CatalystContext):Primary[]{
 if(a.evidenceType==="report")return [];
 const out:Primary[]=[];
 // SEC 2.02 discloses an actual release, but never proves an earnings beat or the market reaction.
 if(a.evidenceType==="sec-filing"&&n.filingItems?.split(",").includes("2.02")&&/\b(?:results of operations|financial results|quarterly results|earnings release|reported earnings)\b/i.test(a.summary??"")){
  out.push({article:a,event:signature("earnings-release","reported financial results",context,a.summary?.slice(0,1100)??"")});
 }
 for(const text of [a.headline,...sentences(a.summary??"").slice(0,70)]){
  if(text.length>1800)continue;
  const kind=classify(text);if(!kind||kind==="macro"||kind==="rating"||kind.startsWith("rating-")||kind.startsWith("target-")||kind.startsWith("earnings-forecast"))continue;
  if(a.evidenceType==="company-announcement"&&!companyMention(a.headline+" "+text,context))continue;
  if(!/\b(?:announc\w+|report\w+|enter\w+|sign\w+|agreed|approved|award\w+|declared|completed|launch\w+|issued|received|acqui\w+|rais\w+|reduc\w+|cut|retir\w+|appoint\w+)\b/i.test(text))continue;
  out.push({article:a,event:signature(kind,text,context)});
 }
 return out;
}
function normalize(raw:NewsInput[],marketTime:number,context?:CatalystContext){
 const result:{article:CatalystNews;input:NewsInput}[]=[];
 for(const n of raw){
  if(!n.headline?.trim()||!n.source?.trim()||!n.url||typeof n.datetime!=="number"||!Number.isFinite(n.datetime)||n.datetime>marketTime+hrs||marketTime-n.datetime>72*hrs)continue;
  try{const u=new URL(n.url);if(u.protocol!=="https:"||u.username||u.password)continue;}catch{continue}
  if(n.relatedTickers?.length&&context&&!n.relatedTickers.some(t=>t.toUpperCase().replace("-",".")===context.symbol.toUpperCase().replace("-",".")))continue;
  const a:CatalystNews={headline:clean(n.headline,360),source:clean(n.source,80),url:n.url,datetime:n.datetime,summary:n.summary?clean(n.summary):undefined};
  if(!a.headline||!a.source)continue;
  a.evidenceType=primaryArticle(n,a,context);
  result.push({article:a,input:n});
 }
 return result.sort((a,b)=>b.article.datetime-a.article.datetime).slice(0,100);
}
export function assessCatalyst(raw:NewsInput[],marketTime:number,direction:"up"|"down",context?:CatalystContext){
 const entries=normalize(raw,marketTime,context);
 const reports:Claim[]=[],primary:Primary[]=[];
 for(const {article,input} of entries){
  if(article.evidenceType!=="report"){primary.push(...primaryEvents(input,article,context));continue;}
  const event=clause(article,direction,context);if(!event)continue;
  const p=publisher(article,context);
  const duplicateIndex=reports.findIndex(r=>duplicate(r.article,article)&&(r.publisher===p||compatible(r.event,event)));
  if(duplicateIndex>=0){
   // Prefer an explicitly attributed wire/publisher over a syndicated copy or an article missing its summary.
   const existing=reports[duplicateIndex];
   if((sourceFor(article.source)&&!sourceFor(existing.article.source))||(!existing.article.summary&&article.summary))reports[duplicateIndex]={article,publisher:p,event};
   continue;
  }
  reports.push({article,publisher:p,event});
 }
 const groups=reports.map(seed=>{
  const matching=reports.filter(r=>Math.abs(r.article.datetime-seed.article.datetime)<=36*hrs&&compatible(seed.event,r.event));
  if(!matching.includes(seed))matching.push(seed);
  const unique=[...new Map([...matching.filter(r=>r!==seed),seed].map(r=>[r.publisher,r])).values()];
  const confirmation=primary.find(p=>Math.abs(p.article.datetime-seed.article.datetime)<=48*hrs&&compatible(seed.event,p.event,true));
  return {seed,unique,confirmation};
 }).sort((a,b)=>Number(!!b.confirmation)-Number(!!a.confirmation)||b.unique.length-a.unique.length||b.seed.event.values.size-a.seed.event.values.size||Math.min(5,b.seed.event.terms.size)-Math.min(5,a.seed.event.terms.size)||b.seed.article.datetime-a.seed.article.datetime);
 const best=groups[0];
 const level:EvidenceLevel=best?(best.confirmation?"confirmed-event":best.unique.length>=2?"corroborated-reporting":"single-source"):"insufficient";
 let explanation:string;
 if(best){
  let reason=best.seed.event.cause.replace(/[.!?]+$/,"").replace(/\s+/g," ").trim();
  if(reason.length>220)reason=reason.slice(0,218).replace(/\s+\S*$/,"")+"…";
  explanation=`Reported ${direction==="up"?"gain":"decline"} catalyst: ${reason}.`;
 }else explanation="Recent coverage does not establish a specific, direction-matched catalyst.";
 const stories=best?[...best.unique.map(r=>r.article),...(best.confirmation?[best.confirmation.article]:[])]:entries.filter(e=>e.article.evidenceType==="report").map(e=>e.article);
 const deduped:CatalystNews[]=[];
 for(const story of stories){if(!deduped.some(x=>duplicate(x,story)))deduped.push(story);}
 // Always retain the primary source link if confirmation was used.
 const display=best?.confirmation?[...deduped.filter(a=>a!==best.confirmation?.article).slice(0,3),best.confirmation.article]:deduped.slice(0,3);
 return {theme:best?labels[best.seed.event.kind]:null,evidenceLevel:level,sourceCount:best?.unique.length??0,explanation,stories:display.map(story=>({headline:story.headline,source:story.source,url:story.url,datetime:story.datetime,evidenceType:story.evidenceType}))};
}
