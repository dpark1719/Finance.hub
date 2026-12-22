"use client";
import {useEffect,useMemo,useState} from "react";
import {rankDailyMovers,type CatalystNews,type EvidenceLevel,type MarketMover} from "@/lib/mover-news";
type News={theme:string|null;sourceCount:number;evidenceLevel:EvidenceLevel;explanation:string;stories:CatalystNews[];available:boolean;primaryCheckedAt?:string|null;primarySourceStatus?:{sec:string;issuer:string}};
const evidenceLabels:Record<EvidenceLevel,string>={
 "confirmed-event":"Confirmed event",
 "corroborated-reporting":"Corroborated reporting",
 "single-source":"Single source",
 "insufficient":"Insufficient evidence",
};
function MoverRow({m,onSelect}:{m:MarketMover;onSelect:(s:string)=>void}){
 const [news,setNews]=useState<News|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true;
  const direction=m.changePct>0?"up":"down";
  fetch("/api/mover-news?"+new URLSearchParams({symbol:m.searchSymbol,time:String(m.marketTime),direction}),{cache:"no-store"})
  .then(async r=>{if(!r.ok)throw Error("News unavailable");return await r.json() as News})
  .then(n=>{if(active)setNews(n)}).catch(()=>{if(active)setFailed(true)});
  return()=>{active=false};
 },[m.searchSymbol,m.marketTime,m.changePct]);
 return <article className="rounded-lg border p-3 dark:border-zinc-700">
  <div className="flex items-start justify-between gap-2"><button className="text-left font-semibold underline decoration-slate-400 underline-offset-2" onClick={()=>onSelect(m.searchSymbol)}>{m.searchSymbol} <span className="font-normal text-xs text-slate-500">{m.companyName}</span></button><span className={"shrink-0 font-mono text-sm font-semibold "+(m.changePct>0?"text-emerald-700 dark:text-emerald-400":"text-red-700 dark:text-red-400")}>{m.changePct>0?"+":""}{m.changePct.toFixed(2)}%</span></div>
  {failed||news?.available===false?<p className="mt-2 text-xs text-slate-500">News feed unavailable; no verified explanation.</p>:!news?<p className="mt-2 text-xs text-slate-500">Checking reported catalysts…</p>:<>
  <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-zinc-300">{evidenceLabels[news.evidenceLevel]}{news.sourceCount>=2&&<span className="font-normal text-slate-500"> · {news.sourceCount} distinct editorial sources</span>}</p>
  <p className="mt-1 text-sm">{news.explanation}</p>
  {news.stories.length>0&&<details className="mt-2 text-xs"><summary className="cursor-pointer font-medium text-blue-700 dark:text-blue-300">Sources ({news.stories.length})</summary>{news.evidenceLevel==="confirmed-event"&&<p className="my-1 text-slate-500">Primary disclosure supports the event, not the reason investors traded.</p>}{news.primaryCheckedAt&&<p className="my-1 text-slate-500">Primary sources checked {new Date(news.primaryCheckedAt).toLocaleString()}.</p>}<ul className="mt-2 space-y-1">{news.stories.map(s=><li key={s.url+s.headline}><a className="underline text-blue-700 dark:text-blue-300" href={s.url} target="_blank" rel="noreferrer">{s.headline}</a> <span className="text-slate-500">({s.source} · {new Date(s.datetime*1000).toLocaleDateString()}{s.evidenceType!=="report"&&s.evidenceType?" · primary":""})</span></li>)}</ul></details>}
  </>}
 </article>;
}
export function DailyMovers({tree,onSelect}:{tree:unknown[];onSelect:(s:string)=>void}){
 const ranked=useMemo(()=>rankDailyMovers(tree),[tree]);
 return <section className="mt-5 rounded-xl border border-slate-200 bg-[var(--card)] p-3 dark:border-zinc-800 sm:p-4">
  <h3 className="text-lg font-semibold">Daily leaders &amp; laggards · reported catalysts</h3>
  <p className="mt-1 text-xs text-slate-500">Latest regular session · {ranked.coverage} dated quotes{ranked.latest?" · "+new Date(ranked.latest*1000).toLocaleString():""}</p>
  <details className="mt-1 text-xs text-slate-500"><summary className="cursor-pointer font-medium">How catalysts are checked</summary><div className="mt-1 space-y-1 leading-relaxed"><p>Finnhub and Yahoo coverage is matched to specific events. A scheduled worker checks SEC and issuer disclosures, then caches primary evidence.</p><p>Syndicated coverage is not independent evidence. A confirmed event verifies the event, not the market&apos;s cause. Unclear reporting stays unverified.</p></div></details>
  {!ranked.coverage?<p className="mt-3 text-sm text-slate-500">Waiting for dated daily quotes.</p>:<div className="mt-3 grid gap-4 md:grid-cols-2">
   {([{label:"Top 5 gainers",list:ranked.gainers},{label:"Top 5 decliners",list:ranked.losers}]).map(g=><div key={g.label} className="min-w-0 space-y-2"><h4 className="font-semibold">{g.label}</h4>{!g.list.length?<p className="text-xs">No matching moves in this snapshot.</p>:g.list.map(m=><MoverRow key={m.searchSymbol+":"+m.marketTime+":"+m.changePct} m={m} onSelect={onSelect}/>)}</div>)}
  </div>}
 </section>;
}
