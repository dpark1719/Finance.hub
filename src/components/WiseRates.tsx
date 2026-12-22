"use client";
import {useEffect,useState} from "react";
import {validWiseAmount,WISE_DOCS,WISE_PRICING,type WiseCurrency,type WiseQuote,type WiseMethod} from "@/lib/wise-quotes";
const fmt=(n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:6});
const defaultAmount=(c:WiseCurrency)=>c==="USD"?1000:c==="JPY"?150000:1000000;
const methodLabel:Record<WiseMethod["method"],string>={BANK_TRANSFER:"Bank transfer",DEBIT:"Debit card",CREDIT:"Credit card",BALANCE:"Wise balance"};
type Pair=[WiseCurrency,WiseCurrency];
type Response={status:"ok";quote:WiseQuote}|{status:"unsupported"|"unavailable"|"invalid";error?:string};
function WisePair({pair,converter}:{pair:Pair;converter:{from:string;to:string;amount:number}}){
 const [reverse,setReverse]=useState(false);
 const [from,to]=reverse?[pair[1],pair[0]]:pair;
 const [input,setInput]=useState(String(defaultAmount(pair[0])));
 const [amount,setAmount]=useState(defaultAmount(pair[0]));
 const [update,setUpdate]=useState(0);
 const [result,setResult]=useState<Response|null>(null);
 const [loading,setLoading]=useState(true);
 const [time,setTime]=useState(Date.now());
 const amountValid=validWiseAmount(from,Number(input));
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   setLoading(true);setResult(null);
   try{
    const r=await fetch("/api/fx/wise?"+new URLSearchParams({from,to,amount:String(amount)}),{cache:"no-store"});
    const d=await r.json() as Response;if(active)setResult(d);
   }catch{if(active)setResult({status:"unavailable"});}
   finally{if(active){setLoading(false);setTime(Date.now());}}
  };
  void load();const t=setInterval(()=>{if(!document.hidden)void load()},120000);
  const clock=setInterval(()=>setTime(Date.now()),15000);
  return()=>{active=false;clearInterval(t);clearInterval(clock)};
 },[from,to,amount,update]);
 const quote=result?.status==="ok"&&result.quote.from===from&&result.quote.to===to&&result.quote.amount===amount&&Date.parse(result.quote.expiresAt)>time?result.quote:null;
 const available=quote?.methods.filter(x=>x.available).sort((a,b)=>b.received-a.received)??[];
 const excluded=quote?.methods.filter(x=>!x.available)??[];
 const wiseUrl=WISE_PRICING+"?"+new URLSearchParams({source:from,target:to,amount:String(amount)});
 return <article className="min-w-0 rounded-xl border p-4 dark:border-zinc-700">
 <div className="flex items-center justify-between"><h3 className="font-semibold">{from} → {to}</h3><button type="button" className="rounded border px-2 py-1 text-xs" aria-label={"Reverse Wise "+from+" "+to} onClick={()=>{setReverse(x=>!x);const a=defaultAmount(to);setInput(String(a));setAmount(a);setResult(null)}}>⇄ Reverse</button></div>
 <label className="mt-2 block text-xs">Total you pay ({from})<input type="number" min={from==="USD"?"0.01":"1"} step={from==="USD"?"0.01":"1"} value={input} onChange={e=>setInput(e.target.value)} aria-label={"Wise amount "+from+" to "+to} className="mt-1 w-full rounded border bg-transparent p-2"/></label>
 <div className="mt-2 flex flex-wrap gap-2"><button className="rounded-md bg-blue-700 text-white px-3 py-1.5 text-xs disabled:opacity-50" disabled={!amountValid} onClick={()=>{setAmount(Number(input));setUpdate(x=>x+1)}}>Get Wise quote</button>{converter.from===from&&converter.to===to&&validWiseAmount(from,converter.amount)&&<button className="rounded-md border px-2 py-1.5 text-xs" onClick={()=>{setInput(String(converter.amount));setAmount(converter.amount);setUpdate(x=>x+1)}}>Use converter amount</button>}</div>
 {Number(input)!==amount&&<p className="mt-2 text-xs text-slate-500">Press Get Wise quote to update the amounts below.</p>}
 {loading?<p className="mt-3 text-sm text-slate-500">Fetching Wise quote…</p>:quote?<><p className="mt-3 text-sm font-medium">1 {from} = {fmt(quote.rate)} {to}</p><p className="text-xs text-slate-500">Total paid: {fmt(amount)} {from} · {new Date(quote.checkedAt).toLocaleTimeString()}</p>
 <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="text-slate-500"><th className="py-1">Funding</th><th>Fee ({from})</th><th>Net ({to})</th></tr></thead><tbody>{available.map((m,i)=><tr key={m.method} className="border-t"><td className="py-2">{methodLabel[m.method]} {i===0&&<span className="block font-medium text-emerald-600">Best available</span>}</td><td>{fmt(m.fee)}</td><td>{fmt(m.received)}</td></tr>)}</tbody></table></div>
 {excluded.map(m=><p key={m.method} className="mt-1 text-[11px] text-slate-500">{methodLabel[m.method]}: {fmt(m.fee)} {from} estimated fee, not available in this anonymous quote; sign in to check eligibility.</p>)}</>:result?.status==="unsupported"?<p className="mt-3 text-sm">Wise’s public transfer API does not quote this direction. {from==="KRW"?"An existing KRW Wise balance may have separate options; sign in to check.":""} No rate or fee inferred.</p>:<p className="mt-3 text-sm text-slate-500">Quote unavailable or expired. Refresh for current pricing.</p>}
 <a href={wiseUrl} className="mt-3 block text-xs underline text-blue-700 dark:text-blue-300" target="_blank" rel="noreferrer">Confirm in Wise calculator ↗</a>
 </article>;
}
export function WiseRates({from,to,amount}:{from:string;to:string;amount:number}){
 const pairs:Pair[]=[["USD","JPY"],["USD","KRW"],["JPY","KRW"]];
 return <section className="mt-6 rounded-2xl border border-slate-200 p-4 dark:border-zinc-800 sm:p-6">
 <h2 className="text-xl font-semibold">Wise exchange rates &amp; transfer fees</h2>
 <p className="mt-1 text-sm text-slate-500">Live, unauthenticated Wise estimates for representative transfer amounts. Change an amount or reverse any pair. Actual fees, rates and eligibility depend on funding, location and account. Estimates are not locked or executable.</p>
 <div className="mt-4 grid gap-3 lg:grid-cols-3">{pairs.map(pair=><WisePair key={pair.join("-")} pair={pair} converter={{from,to,amount}}/>)}</div>
 <p className="mt-3 text-xs text-slate-500"><a href={WISE_DOCS} target="_blank" rel="noreferrer" className="underline">Wise quote documentation</a> · Fees use the provider’s total fee and net recipient amount. No sign-in, transfers, or personal account access.</p>
 </section>;
}
