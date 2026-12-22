export { assessCatalyst, type CatalystNews, type NewsInput, type EvidenceLevel, type CatalystContext } from "./mover-catalyst";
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
