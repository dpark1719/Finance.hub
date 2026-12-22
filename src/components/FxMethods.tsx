'use client';
import {useState} from 'react';
import {evaluateFxQuote} from '@/lib/fx-quotes';
const WISE='https://wise.com/us/pricing/send-money/';
const SEOUL='https://english.visitseoul.net/Money/';
const VISA='https://www.visa.com/en-us/personal/travel/exchange-rate-calculator';
const DCC='https://www.visa.com/en-us/personal/travel/dynamic-currency-conversion';
const JNTO='https://www.japan.travel/en/plan/currency/';
const SEVEN='https://www.sevenbank.co.jp/intlcard/card2.html';
const f=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const rateFmt=(n:number)=>n.toLocaleString('en-US',{maximumSignificantDigits:7});
export function FxMethods({from,to,amount,reference}:{from:string;to:string;amount:number;reference:{rate:number;date:string}|null}){
 const [quotes,setQuotes]=useState<Record<string,string>>({});
 const korea=[from,to].includes('KRW'),japan=[from,to].includes('JPY');
 const options=[{id:'atm',name:'Local ATM with debit card',href:japan?SEVEN:VISA,note:'Check ATM operator fee and your bank’s withdrawal/FX fees. Choose local currency instead of ATM conversion.'},{id:'exchange',name:korea?'Authorized Myeongdong exchange office':'Licensed currency exchange office',href:korea?SEOUL:japan?JNTO:undefined,note:korea?'Compare displayed cash-buying rates at several Myeongdong or Dongdaemun counters and confirm final won, including fees. Bring your physical passport.':'Compare actual cash received after commission and spread; confirm identity requirements.'},{id:'bankcash',name:'Bank or airport currency counter',href:japan?JNTO:korea?SEOUL:undefined,note:'Useful for arrival cash, but compare the final amount and fees; convenience is not proof of lowest price.'}];
 const freshReference=reference&&Number.isFinite(Date.parse(reference.date))&&Date.now()-Date.parse(reference.date)>=-86400000&&Date.now()-Date.parse(reference.date)<=5*86400000?reference:null;
 const validAmount=Number.isFinite(amount)&&amount>0&&from!==to;
 const results=options.flatMap(o=>{const input=quotes[o.id];if(!input?.trim()||!validAmount)return [];const result=evaluateFxQuote(amount,Number(input),freshReference?.rate);return result?[{...o,...result,received:Number(input)}]:[];}).sort((a,b)=>b.received-a.received);
 return <section className="mt-8 space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-zinc-800 sm:p-6">
  <div><h2 className="text-xl font-semibold">How to get the most currency for your money</h2><p className="mt-1 text-sm text-slate-500">Compare all-in cost, not just a provider’s exchange rate. The ECB reference is not a guaranteed customer rate.</p></div>
  <div className="grid gap-3 md:grid-cols-3 text-sm">
   <article className="rounded-lg border p-3 dark:border-zinc-700"><h3 className="font-semibold">Sending to a bank account</h3><p>Start with <a href={WISE} className="underline text-blue-700 dark:text-blue-300" target="_blank" rel="noreferrer">Wise</a> and compare the net result against your bank. Fees vary by amount, funding and currency.</p></article>
   <article className="rounded-lg border p-3 dark:border-zinc-700"><h3 className="font-semibold">Card purchases abroad</h3><p>Use a card with no foreign-transaction fee if you have one; select the local currency and decline dynamic currency conversion when appropriate. <a href={DCC} className="underline text-blue-700 dark:text-blue-300" target="_blank" rel="noreferrer">Visa guidance</a>.</p></article>
   <article className="rounded-lg border p-3 dark:border-zinc-700"><h3 className="font-semibold">Cash in Korea / Japan</h3><p>Korea: compare authorized Myeongdong or Dongdaemun vendors; bring a passport. <a className="underline" href={SEOUL} target="_blank" rel="noreferrer">Visit Seoul</a>. Japan: compare a <a className="underline" href={SEVEN} target="_blank" rel="noreferrer">Seven Bank ATM</a> using a low-fee debit card with a counter; fees vary by card.</p></article>
  </div>
  <div className="rounded-xl border p-3 dark:border-zinc-700"><h3 className="font-semibold">Compare cash-in-hand quotes</h3><p className="my-1 text-xs">Use the converter amount as the total you pay, including fees. Enter the net amount each quote delivers. Only compare the same goal and currency pair.</p>

  <p className="text-sm font-medium">{validAmount?`${f(amount)} ${from} total paid → ${to}`:'Choose a positive converter amount and distinct currencies.'} {freshReference&&validAmount?`· Reference ${f(amount*freshReference.rate)} ${to} (${freshReference.date})`:'· Click Convert for a current reference if needed.'}</p>
  <div className="grid gap-3 mt-3 sm:grid-cols-3">{options.map(o=><div key={o.id} className="rounded-lg border p-3 dark:border-zinc-700 text-sm"><h4 className="font-semibold">{o.href?<a href={o.href} target="_blank" rel="noreferrer" className="text-blue-700 underline dark:text-blue-300">{o.name} ↗</a>:o.name}</h4><p className="mt-1 text-xs min-h-16">{o.note}</p><label className="block mt-2 text-xs">Net received ({to})<input disabled={!validAmount} type="number" min="0" step="any" value={quotes[o.id]??''} onChange={e=>setQuotes(x=>({...x,[o.id]:e.target.value}))} className="block w-full mt-1 rounded border p-2 bg-transparent" placeholder="Enter quote"/></label></div>)}</div>
  {results.length>0&&<div className="mt-3 space-y-1 text-sm" aria-live="polite">{results.length>1&&<p className="font-semibold">Highest entered payout: {results[0].name} · {f(results[0].received)} {to}</p>}{results.map(r=><p key={r.id}>{r.name}: {f(r.received)} {to} · effective rate {rateFmt(r.effectiveRate)}{r.costPct!=null&&` · ${r.costPct.toFixed(2)}% below reference (signed)`}</p>)}</div>}
  <p className="mt-2 text-xs text-slate-500">Cash quotes are manually entered, not fetched from providers. A negative reference difference can reflect different rate timing. Never assume advertised zero fees means best payout.</p>
  </div>
 </section>;
}
