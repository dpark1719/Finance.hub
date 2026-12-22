"use client";
import {useEffect,useState} from "react";
import {RAKUTEN_CARD_CHECKED,rakutenSnapshot,type RakutenOffer} from "@/lib/rakuten-card-offers";
export function useRakutenCardOffers(refresh:number){
 const [feed,setFeed]=useState<{offers:RakutenOffer[];checkedAt:string}|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true;
  const load=async()=>{try{const r=await fetch("/api/credit-cards/rakuten",{cache:"no-store"});if(!r.ok)throw Error("Unavailable");const data=await r.json();if(active){setFeed(data);setFailed(false);}}catch{if(active){setFeed(null);setFailed(true);}}};
  void load();const timer=setInterval(()=>{if(!document.hidden)void load()},5*60000);
  return()=>{active=false;clearInterval(timer)};
 },[refresh]);
 return {offers:feed?.offers??rakutenSnapshot(),checkedAt:feed?.checkedAt??RAKUTEN_CARD_CHECKED,live:feed!==null,failed};
}
