/** A relative asking-price comparison within a single fresh dealer search, not an
 * appraisal. Require the same model and known trim, similar year and mileage. */
type Comparable = {id:string;year:number;make:string;model:string;trim:string|null;price:number;miles:number};
const norm=(s:string)=>s.toLowerCase().trim().replace(/\s+/g," ");
export function compareDealerPrice(target:Comparable, results:Comparable[]) {
  if (!target.trim || !Number.isFinite(target.price) || target.price<=0) return null;
  const peers=results.filter(x=>x.id!==target.id && x.trim && norm(x.trim)===norm(target.trim!) &&
    norm(x.make)===norm(target.make)&&norm(x.model)===norm(target.model)&&Math.abs(x.year-target.year)<=1&&
    Math.abs(x.miles-target.miles)<=20000&&Number.isFinite(x.price)&&x.price>0).map(x=>x.price).sort((a,b)=>a-b);
  if(peers.length<3)return null;
  const middle=Math.floor(peers.length/2);
  const median=peers.length%2?peers[middle]:(peers[middle-1]+peers[middle])/2;
  return {samples:peers.length,median,difference:target.price-median,relativePct:100*(target.price/median-1)};
}
