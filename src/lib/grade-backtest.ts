/** Grade methodology identifier stored in the existing metrics JSON. Old snapshots
 * do not have the same rules and must not be used as starting grades. */
export const GRADE_METHOD = "fundamental-v2-2026-12-18";
export type GradeSnapshot = {symbol:string;snapshot_date:string;composite_score:number|null;composite_grade:string|null;last_price:number|null;metrics?:Record<string,unknown>|null};
const DAY=86400000;
export function gradeBacktest(rows:GradeSnapshot[],horizonDays:number) {
  const horizon=Math.max(7, Math.min(365, Math.trunc(horizonDays)||30));
  const buckets:Record<string,{returns:number[];symbols:Set<string>}> = Object.fromEntries(["A","B","C","D","F"].map(g=>[g,{returns:[],symbols:new Set<string>()}]));
  const bySymbol=new Map<string,GradeSnapshot[]>();
  for(const row of rows) {
    if(!row.symbol||!Number.isFinite(Date.parse(row.snapshot_date))||row.last_price==null||!Number.isFinite(Number(row.last_price))||Number(row.last_price)<=0)continue;
    const series=bySymbol.get(row.symbol)??[];
    series.push(row);bySymbol.set(row.symbol,series);
  }
  for(const [symbol, series] of bySymbol) {
    series.sort((a,b)=>a.snapshot_date.localeCompare(b.snapshot_date));
    let nextStart=-Infinity;
    for(let i=0;i<series.length;i++) {
      const start=series[i], time=Date.parse(start.snapshot_date),grade=start.composite_grade;
      if(time<nextStart||!grade||!Object.hasOwn(buckets,grade)||start.composite_score==null||start.metrics?._methodology!==GRADE_METHOD)continue;
      const target=time+horizon*DAY;
      const end=series.slice(i+1).find(x=>Date.parse(x.snapshot_date)>=target);
      if(!end||Date.parse(end.snapshot_date)>target+5*DAY)continue;
      buckets[grade].returns.push((Number(end.last_price)/Number(start.last_price)-1)*100);
      buckets[grade].symbols.add(symbol);
      // Do not treat overlapping daily forward returns for the same stock as independent samples.
      nextStart=Date.parse(end.snapshot_date);
    }
  }
  const summary=Object.fromEntries(Object.entries(buckets).map(([g,b])=>[g,{sampleSize:b.returns.length,uniqueSymbols:b.symbols.size,avgReturnPct:b.returns.length?b.returns.reduce((n,r)=>n+r,0)/b.returns.length:null}]));
  const totalSamples=Object.values(summary).reduce((n,b)=>n+b.sampleSize,0);
  const uniqueSymbols=new Set(Object.values(buckets).flatMap(b=>[...b.symbols])).size;
  return {horizonDays:horizon,buckets:summary,totalSamples,uniqueSymbols,methodology:GRADE_METHOD,insufficientData:totalSamples<20||uniqueSymbols<5,
    note:"Non-overlapping same-symbol windows; current-method grades only. Unadjusted price returns, not total or benchmark-relative returns. Watchlist selection and market exposure can bias results; this does not establish predictive performance."};
}
