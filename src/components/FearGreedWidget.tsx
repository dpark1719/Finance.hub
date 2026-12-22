"use client";

import { useEffect, useState } from "react";

type FearGreedSnapshot = {
  score: number | null;
  label: string | null;
  source: string;
  error?: string;
  asOf?: string;
};

/** Market-wide sentiment gauge, relocated here from the per-stock report (REVIEW.md:
 * identical on every ticker, so it belongs on the dashboard, not a single-stock card). */
export function FearGreedWidget() {
  const [data, setData] = useState<FearGreedSnapshot | null>(null);

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/fear-greed")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setData({ score: null, label: null, source: "Fear & Greed Index", error: "unavailable" });
      });
    return () => {
      cancelled = true;
    };
  }, [retry]);

  const score = data?.score ?? null;
  const zones = [
    {start:0,end:25.5,label:"Extreme fear", color:"#dc2626"},
    {start:25.5,end:46.5,label:"Fear",color:"#f97316"},
    {start:46.5,end:54.5,label:"Neutral",color:"#eab308"},
    {start:54.5,end:75.5,label:"Greed",color:"#84cc16"},
    {start:75.5,end:100,label:"Extreme greed",color:"#16a34a"},
  ];
  const point=(value:number,radius=74)=>{const a=Math.PI*(1-value/100);return [100+radius*Math.cos(a),94-radius*Math.sin(a)]};
  const arc=(start:number,end:number)=>{const a=point(start),b=point(end);return `M ${a[0]} ${a[1]} A 74 74 0 0 1 ${b[0]} ${b[1]}`};
  const needle=score==null?null:point(score,61);
  return (
    <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-950/40 p-5">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Crypto Fear &amp; Greed</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">
        Bitcoin sentiment from <a className="underline" href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noreferrer">Alternative.me</a>. Excluded from equity ratings.
      </p>
      <div className="mx-auto mt-2 max-w-[250px]">
        <svg viewBox="0 0 200 114" className="w-full" role="img" aria-label={score==null?"0 to 100 sentiment gauge; current reading unavailable":`Sentiment ${score} out of 100, ${data?.label ?? ""}`}>
          {zones.map(z=><path key={z.label} d={arc(z.start+0.6,z.end-0.6)} stroke={z.color} strokeWidth="15" fill="none"><title>{z.label}</title></path>)}
          {needle&&<><line x1="100" y1="94" x2={needle[0]} y2={needle[1]} stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/><circle cx="100" cy="94" r="4.5" fill="currentColor"/></>}
          <text x="15" y="111" fontSize="10" fill="currentColor">0</text><text x="100" y="11" fontSize="10" textAnchor="middle" fill="currentColor">50</text><text x="185" y="111" fontSize="10" textAnchor="end" fill="currentColor">100</text>
        </svg>
        <div className="flex items-baseline justify-center gap-2"><span className="font-mono text-3xl font-semibold">{score==null?"—":Math.round(score)}</span>{data?.label&&<span className="text-sm font-medium">{data.label}</span>}</div>
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-x-2 gap-y-1 text-[10px] text-slate-600 dark:text-zinc-400">{zones.map((z,i)=><span key={z.label} className="whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{backgroundColor:z.color}}/>{z.label} ({["0–25","26–46","47–54","55–75","76–100"][i]})</span>)}</div>
      {data?.asOf && <p className="mt-2 text-xs text-slate-500">Updated {data.asOf.slice(0,10)} UTC</p>}
      {data?.error && !data.label && (
        <div className="mt-2 text-xs text-slate-500 dark:text-zinc-500">{data.error} <button className="underline" onClick={() => {setData(null);setRetry(x=>x+1);}}>Retry</button></div>
      )}
      {!data && <p className="text-xs text-slate-500">Loading sentiment…</p>}
    </div>
  );
}
