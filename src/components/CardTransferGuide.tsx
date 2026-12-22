"use client";

import { CardBrandIcon } from "@/components/CardBrandIcon";
import {PROGRAM_ISSUER, canonicalIssuer} from "@/lib/card-brands";
import { InfoDetails } from "@/components/InfoDetails";

import { SentenceText } from "@/components/SentenceText";
import {useState} from "react";
import {ALLIANCES,TRANSFERS_CHECKED,TRANSFER_PROGRAMS,cardTransfer,cardTransferTags,TRANSFER_STATUS_LABELS,type CardTransfer,type Partner} from "@/lib/card-transfers";
import type {CreditCardDto} from "@/lib/card-offers";
const styles="rounded-full border px-2 py-0.5 text-[11px] leading-5";
const linkStyle="underline text-blue-700 dark:text-blue-300";
function PartnerList({partners}:{partners:Partner[]}){
 return <div className="grid gap-2 sm:grid-cols-2">{(["airline","hotel","other"] as const).map(type=>{
 const items=partners.filter(p=>p.type===type);
 return items.length>0&&<div key={type}><p className="font-semibold capitalize">{type==="other"?"Other":type==="airline"?"Airline programs":"Hotels"}</p><ul className="mt-1 space-y-1 text-xs">{items.map(p=><li key={p.name} className="flex items-start justify-between gap-2"><span>{p.name}{p.alliance&&<span className="block text-[10px] text-slate-500">{p.alliance}</span>}</span>{p.ratio&&<span className="shrink-0 font-mono">{p.ratio}</span>}</li>)}</ul></div>;
 })}</div>;
}
export function CardTransferGuide({cards}:{cards:CreditCardDto[]}){
 const [selected,setSelected]=useState("Star Alliance");
 const major=["Chase","American Express","Capital One","Citi","Wells Fargo"];
 const otherIssuers=Array.from(new Set(cards.map(c=>canonicalIssuer(c.issuer,c.name)))).filter(i=>!major.includes(i)).sort();
 const primaryTabs=[...ALLIANCES.map(a=>({id:a.name,label:a.name})),...Object.keys(TRANSFER_PROGRAMS).map(id=>({id,label:({chase:"Chase",amex:"Amex",capital:"Capital One",citi:"Citi",wells:"Wells Fargo",bilt:"Bilt"} as Record<string,string>)[id]}))];
 const otherTabs=otherIssuers.map(issuer=>({id:"issuer-"+issuer,label:issuer}));
 const tabs=[...primaryTabs,...otherTabs];
 const currentIssuer=selected.startsWith("issuer-")?selected.slice(7):undefined;
 const issuerCards=cards.filter(c=>canonicalIssuer(c.issuer,c.name)===currentIssuer);
 const issuerPrograms=Array.from(new Set(issuerCards.map(cardTransfer).filter(x=>x.kind==="loyalty").map(x=>x.label)));
 const currentAlliance=ALLIANCES.find(a=>a.name===selected);
 const currentProgram=TRANSFER_PROGRAMS[selected];
 return <section id="transfer-guide" className="rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-zinc-800 dark:bg-zinc-900/60 sm:p-6">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold">Airline alliances &amp; transfer partners</h2><span className="text-xs text-slate-500">Checked {TRANSFERS_CHECKED}</span></div>
 <InfoDetails label="How alliances and transfers work"><p>Airline alliances are networks of carriers, not places to send bank points.<br /> First transfer to a specific loyalty program; then use that program to book eligible partner flights.<br /> Hotel points are a separate set of loyalty programs.</p></InfoDetails>
 <div role="tablist" aria-label="Alliance and card issuer transfer guides" className="mt-4 flex flex-wrap gap-1.5 border-b pb-3 dark:border-zinc-700">{tabs.map((t,i)=><button key={t.id} role="tab" id={"transfer-tab-"+t.id.replaceAll(" ","-")} aria-controls="transfer-panel" aria-selected={selected===t.id} tabIndex={selected===t.id?0:-1} onClick={()=>setSelected(t.id)} onKeyDown={e=>{
 if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
 e.preventDefault(); const next=e.key==="Home"?0:e.key==="End"?tabs.length-1:(i+(e.key==="ArrowLeft"?-1:1)+tabs.length)%tabs.length;
 setSelected(tabs[next].id); document.getElementById("transfer-tab-"+tabs[next].id.replaceAll(" ","-"))?.focus();
 }} className={"inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition "+(selected===t.id?"border-blue-600 bg-blue-700 text-white":"border-slate-200 hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800")}><CardBrandIcon label={PROGRAM_ISSUER[t.id]??t.label} size={17}/>{t.label}</button>)}</div>
 <div role="tabpanel" id="transfer-panel" aria-labelledby={"transfer-tab-"+selected.replaceAll(" ","-")} className="mt-4">
 {currentAlliance&&<div><h3 className="text-lg font-semibold">{currentAlliance.name}</h3><p className="mt-1 text-sm font-medium">{currentAlliance.example}</p><p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{currentAlliance.meaning}</p><p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Transfer pathways by rewards program</p><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(TRANSFER_PROGRAMS).map(([id,p])=>{const matches=p.partners.filter(x=>x.alliance===currentAlliance.name);return matches.length>0&&<article key={p.name} className="rounded-xl border p-3 dark:border-zinc-700"><h4 className="flex items-center gap-1.5 text-sm font-semibold"><CardBrandIcon label={PROGRAM_ISSUER[id]??p.name} size={17}/>{p.name}</h4><p className="mt-1 text-xs leading-relaxed">{matches.map(x=>x.name).join(" · ")}</p></article>})}</div><a className={linkStyle+" mt-3 inline-block text-xs"} href={currentAlliance.source} target="_blank" rel="noreferrer">Official airline alliance ↗</a></div>}
 {currentIssuer&&<div><h3 className="text-lg font-semibold">{currentIssuer}</h3><p className="mt-2 text-sm">No flexible airline/hotel transfer program verified for the cards from this issuer in the current catalog. Co-branded products may earn a specified loyalty currency directly.</p>{issuerPrograms.length>0&&<div className="mt-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Co-branded programs in this catalog</p><div className="mt-2 flex flex-wrap gap-1">{issuerPrograms.map(p=><span key={p} className={styles+" border-slate-300 dark:border-zinc-700"}>{p}</span>)}</div></div>}<p className="mt-2 text-xs text-slate-500">See each card’s official terms for exact earning and redemption eligibility.</p></div>}
 {currentProgram&&<div><h3 className="text-lg font-semibold">{currentProgram.name} <span className="text-sm font-normal text-slate-500">· {currentProgram.partners.length} listed programs</span></h3><p className="my-2 text-sm text-slate-600 dark:text-slate-400"><SentenceText text={currentProgram.note} /></p><PartnerList partners={currentProgram.partners}/><a className={linkStyle+" mt-3 inline-block text-xs"} href={currentProgram.source} target="_blank" rel="noreferrer">Official partner list / current terms ↗</a></div>}
 </div>
 <InfoDetails label="What the transfer tags mean" className="mt-3"><p>Card tags distinguish <strong>direct</strong> transfers, <strong>combine first</strong> (requires an eligible paired card) and <strong>co-branded</strong> rewards.<br /> A ratio of 1:1 means 1,000 points become 1,000 partner points.<br /> Check availability, fees and rates before transferring: transfers are generally irreversible and do not grant elite status or lounge access.</p></InfoDetails>
 </section>;
}
export function CardTransferBadges({transfer}:{transfer:CardTransfer}){
 const status=TRANSFER_STATUS_LABELS[transfer.kind];
 const tags=cardTransferTags(transfer);
 if(transfer.kind==="none")return <div className="mt-2 text-xs text-slate-500" title={transfer.note}>{transfer.label}</div>;
 return <div className="mt-3">
 <div className="flex flex-wrap items-center gap-1"><span className={styles+(transfer.kind==="direct"?" border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200":" border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200")}>{status}</span><span className="text-xs font-semibold">{transfer.label}</span></div>
 <div className="mt-2 flex flex-wrap gap-1">{tags.map(t=><span key={t} className={styles+" border-slate-300 bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 inline-flex items-center gap-1"}><CardBrandIcon label={t} size={14}/>{t}</span>)}</div>
 <InfoDetails label="Transfer eligibility"><p><SentenceText text={transfer.note} /></p></InfoDetails>
 {transfer.kind!=="loyalty"&&<details className="mt-2 text-xs"><summary className="cursor-pointer font-medium text-blue-700 dark:text-blue-300">{transfer.partners.length} eligible partner programs {transfer.kind==="pool"?"with paired card":""}</summary><div className="mt-2"><PartnerList partners={transfer.partners}/></div>{transfer.source&&<a className={linkStyle+" mt-2 inline-block"} href={transfer.source} target="_blank" rel="noreferrer">Official terms ↗</a>}</details>}
 </div>;
}
