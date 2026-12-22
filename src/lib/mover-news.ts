export type NewsInput={headline?:string;source?:string;url?:string;datetime?:number};
export type CatalystNews={headline:string;source:string;url:string;datetime:number};
export type MoversLeaf={searchSymbol:string;companyName?:string;changePct:number|null;marketTime?:number|null};
export type MarketMover=MoversLeaf & {changePct:number;marketTime:number};
export function rankDailyMovers(tree:unknown[],now=Date.now()){
 const leaf:MarketMover[]=[];
 function walk(n:unknown) {
  if(!n||typeof n!=="object")return;
  const r=n as MoversLeaf&{children?:unknown[]};
  if(Array.isArray(r.children)){r.children.forEach(walk);return;}
  if(typeof r.searchSymbol!=="string"||typeof r.changePct!=="number"||!Number.isFinite(r.changePct)||typeof r.marketTime!=="number"||!Number.isFinite(r.marketTime)||r.marketTime*1000>now+60000||now-r.marketTime*1000>4*86400000)return;
  leaf.push({...r,changePct:r.changePct,marketTime:r.marketTime});
 }
 tree.forEach(walk);
 // Don't mix stale or previous-session quotes with the latest session.
 const latest=Math.max(0,...leaf.map(l=>l.marketTime));
 const covered=leaf.filter(l=>latest-l.marketTime<=8*3600);
 return {latest,coverage:covered.length,gainers:covered.filter(x=>x.changePct>0).sort((a,b)=>b.changePct-a.changePct).slice(0,5),losers:covered.filter(x=>x.changePct<0).sort((a,b)=>a.changePct-b.changePct).slice(0,5)};
}
const themes:[string,RegExp][]=[
 ["Earnings or financial results",/\b(earnings|quarterly results|profit|revenue|sales|eps)\b/i],
 ["Guidance or outlook",/\b(guidance|outlook|forecast|projection)\b/i],
 ["Analyst rating or target",/\b(upgrade[ds]?|downgrade[ds]?|price target|analyst rating)\b/i],
 ["Merger or acquisition",/\b(acquisition|acquires?|merger|takeover|buyout)\b/i],
 ["Regulatory or legal development",/\b(regulat\w+|lawsuit|investigation|approval|fda|settlement)\b/i],
 ["Product, partnership or contract",/\b(contract|partnership|launch|deal|product|order[s]?)\b/i],
 ["Dividend, buyback or financing",/\b(dividend|buyback|capital raise|offering)\b/i],
 ["Sector or macroeconomic news",/\b(tariff|interest rate|inflation|sector|oil prices|fed|jobs report)\b/i],
];
export function assessCatalyst(raw:NewsInput[], marketTime:number, direction:"up"|"down"){
 const seen=new Set<string>();
 const news:CatalystNews[]=raw.flatMap(n=>{
  if(!n.headline?.trim()||!n.source?.trim()||!n.url||typeof n.datetime!=="number"||!Number.isFinite(n.datetime)||n.datetime>marketTime+3600||marketTime-n.datetime>72*3600)return [];
  try{if(new URL(n.url).protocol!=="https:")return [];}catch{return [];}
  const key=n.headline.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  if(seen.has(key))return [];seen.add(key);
  return [{headline:n.headline.trim().slice(0,260),source:n.source.trim().slice(0,80),url:n.url,datetime:n.datetime}];
 }).sort((a,b)=>b.datetime-a.datetime).slice(0,35);
 const move=direction==="up"?/\b(rises?|rose|rall(?:y|ies|ied)|jump\w*|surge\w*|gain\w*|soar\w*|climb\w*)\b/i:/\b(falls?|fell|drop\w*|slump\w*|sink\w*|plung\w*|declin\w*|tumble\w*|slide\w*|slid)\b/i;
 const cause=/\b(after|following|as|on news|on reports|amid|because|due to|driven by)\b/i;
 const candidates=themes.map(([label,p])=>({label,stories:news.filter(n=>move.test(n.headline)&&cause.test(n.headline)&&p.test(n.headline))})).filter(x=>x.stories.length>0).map(x=>({...x,count:new Set(x.stories.map(n=>n.source.toLowerCase())).size})).sort((a,b)=>b.count-a.count);
 const best=candidates[0];
 // Distinct source labels are not a guarantee of editorial independence.
 return {theme:best?.label??null,sourceCount:best?.count??0,stories:(best?[...best.stories,...news.filter(n=>!best.stories.includes(n))]:news).slice(0,3)};
}
