"use client";
import {CARD_NEWS,CARD_NEWS_CHECKED} from "@/lib/card-news";
import {useEffect,useState} from "react";
export function CardNews(){
 const [stale,setStale]=useState(false);
 useEffect(()=>{const id=setTimeout(()=>setStale(Date.now()-Date.parse(CARD_NEWS_CHECKED)>8*86400000),0);return()=>clearTimeout(id)},[]);
 return <section className="mb-6 rounded-2xl border border-slate-200 bg-[var(--card)] p-4 dark:border-zinc-800 sm:p-5">
 <h2 className="text-xl font-semibold">Credit card news &amp; changes</h2>
 <p className="mt-1 text-xs text-slate-500">Curated US news · last checked {CARD_NEWS_CHECKED} {stale?"· Older briefing — check the linked sources for new developments.":"· Confirmed announcements, proposals and rumors are labeled separately."}</p>
 <div className="mt-3 grid gap-3 md:grid-cols-2">{CARD_NEWS.map(n=><article key={n.title} className="rounded-xl border p-3 text-sm dark:border-zinc-700"><div className="mb-1 flex flex-wrap items-center gap-2 text-xs"><span className={n.status==="Confirmed"?"rounded-full bg-emerald-100 px-2 py-1 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300":"rounded-full bg-amber-100 px-2 py-1 text-amber-900 dark:bg-amber-950 dark:text-amber-200"}>{n.status}</span><time className="text-slate-500" dateTime={n.date}>{n.date}</time></div><h3 className="font-semibold">{n.title}</h3><p className="mt-1 leading-relaxed text-slate-700 dark:text-zinc-300">{n.summary}</p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">{n.sources.map(s=><a key={s.url} className="underline text-blue-700 dark:text-blue-300" target="_blank" rel="noreferrer" href={s.url}>{s.label} ↗</a>)}</div></article>)}</div>
 </section>;
}
