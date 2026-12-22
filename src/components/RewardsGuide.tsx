"use client";
import { useEffect, useState } from "react";

const checkedDate = "Dec 21, 2026";
const rakutenEnd = Date.parse("2027-01-01T07:59:59Z");
const refreshBy = Date.parse("2026-12-29T06:00:00Z");
const chase = "https://creditcards.chase.com/refer-a-friend";
function Link({href,children}:{href:string;children:React.ReactNode}) {
  return <a href={href} target="_blank" rel="noreferrer" className="underline text-blue-700 dark:text-blue-300">{children}</a>;
}
const referrals = [
  ["Chase Freedom", "$50", "$500/year"],
  ["Chase Freedom Rise", "$25", "$250/year"],
  ["Chase Sapphire", "15,000 points", "100,000 points/year"],
  ["Chase Southwest", "20,000 points", "100,000 points/year"],
  ["Chase United", "10,000 miles", "100,000 miles/year"],
  ["Chase Marriott", "40,000 points", "200,000 points/year"],
  ["Chase IHG", "10,000 points", "50,000 points/year"],
  ["Chase Amazon", "$50 gift card", "$500/year"],
];
export function RewardsGuide() {
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{const id=setTimeout(()=>setNow(Date.now()),0);return()=>clearTimeout(id)},[]);
  const recent=now!==null && now<refreshBy;
  const promo=now!==null && now<=rakutenEnd;
  return <details open className="mb-8 rounded-2xl border border-slate-200 bg-white/95 p-4 dark:border-zinc-800 dark:bg-zinc-900/60 sm:p-6">
    <summary className="cursor-pointer text-xl font-semibold">Maximize rewards: cash back, welcome bonuses &amp; referrals</summary>
    <p className="mt-2 text-xs text-slate-500">Public US terms spot-checked {checkedDate}. {recent?"Offers may change before the next check.":"Amounts below are historical snapshots: verify the current offer before using them."} No personalized or referral links are used here.</p>
    <div className="mt-4 grid gap-3 md:grid-cols-2 text-sm">
      <article className="rounded-xl border p-4 dark:border-zinc-700">
        <h3 className="font-semibold">Rakuten · welcome offer</h3>
        <p className="mt-1"><Link href="https://www.rakuten.com/">Public signup offer</Link>: extra 10% cash back, up to $50, on eligible purchases under the displayed terms. Not an automatic $50; check your signup page and timing.</p>
        <h3 className="mt-3 font-semibold">Rakuten · refer a friend</h3>
        <p className="mt-1">{promo?"$50 for the referrer per qualified referral.":"Previously checked: $50 per qualified referral (promotion through Dec 31, 2026)."} The offer advertised give/get $50; the friend’s actual new-member offer can vary. Qualifying $50 spend within 90 days, US/DC terms, eligible purchases only. Signup promotion Oct 1–Dec 31, 2026, 11:59 p.m. PT. Do not add both welcome amounts together.</p>
        <p className="mt-2"><Link href="https://www.rakuten.com/referral/default.do">Current Rakuten referral terms ↗</Link></p>
      </article>
      <article className="rounded-xl border p-4 dark:border-zinc-700">
        <h3 className="font-semibold">Stack only eligible rewards</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Compare Rakuten, <Link href="https://www.topcashback.com/">TopCashback</Link> and the retailer’s own offer; choose one eligible portal.</li>
          <li>Use a portal-approved coupon if permitted; activate the portal before shopping. Unlisted codes, returns, taxes, shipping or gift cards may be excluded.</li>
          <li>Pay with the best eligible rewards card; check targeted Amex Offers or Chase Offers for stackability first.</li>
          <li>Redeem as cash or eligible Membership Rewards with Rakuten; do not count both.</li>
        </ol>
        <p className="mt-2 rounded-lg bg-slate-100 p-2 text-xs dark:bg-zinc-800">Example only: $100 eligible after coupon × 5% portal + 2% card = $7 rewards, before any fees. Pay in full and buy only what you planned.</p>
        <p className="mt-2"><Link href="https://www.rakuten.com/blog/how-to-combine-coupons-and-cash-back-without-missing-the-savings/">Rakuten stacking guidance ↗</Link></p>
      </article>
    </div>
    <div className="mt-4 rounded-xl border p-4 dark:border-zinc-700">
      <h3 className="font-semibold">Card referral rewards · public snapshot</h3>
      <p className="mt-1 text-xs text-slate-500">Chase amounts per eligible approved referral, subject to the cardholder’s own eligible offer and annual cap.</p>
      <div className="overflow-x-auto mt-2"><table className="w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="p-2">Program</th><th className="p-2">Referrer gets</th><th className="p-2">Published cap</th></tr></thead><tbody>{referrals.map(([name,amount,cap])=><tr key={name} className="border-t dark:border-zinc-800"><td className="p-2">{name}</td><td className="p-2 font-medium">{amount}</td><td className="p-2">{cap}</td></tr>)}</tbody></table></div>
      <p className="mt-2 text-sm"><Link href={chase}>Chase official referral terms ↗</Link>. <Link href="https://www.americanexpress.com/us/customer-service/faq.refer-a-friend-eligibility.html">Amex</Link>, <Link href="https://www.capitalone.com/credit-cards/refer-a-friend/">Capital One</Link>, <Link href="https://www.discover.com/credit-cards/exclusives/sharediscover/">Discover</Link> and <Link href="https://www.topcashback.com/refer-a-friend/">TopCashback</Link>: current amount depends on the program, account and offer; check before sharing. Compare the friend’s signup bonus against the public offer separately.</p>
    </div>
    <div className="mt-4 rounded-xl border p-4 dark:border-zinc-700 text-sm">
      <h3 className="font-semibold">Issuer offer spot-checks</h3>
      <p className="mt-1 text-xs text-slate-500">As of {checkedDate}; not an audit of every card or individual approval guarantee.</p>
      <ul className="mt-2 space-y-1">
        <li><Link href="https://creditcards.chase.com/rewards-credit-cards/sapphire/preferred">Chase Sapphire Preferred</Link>: 75k points after $5k in 3 months, $95 fee; matched feed.</li>
        <li><Link href="https://www.capitalone.com/credit-cards/">Capital One Venture X</Link>: 75k miles after $4k in 3 months, $395 fee; matched feed.</li>
        <li><Link href="https://www.capitalone.com/credit-cards/">Capital One Savor</Link>: public $200 after $500 in 3 months vs feed $250; held from ranking until the feed agrees.</li>
        <li><Link href="https://www.americanexpress.com/us/credit-cards/card/gold-card/">Amex Gold</Link> / <Link href="https://www.americanexpress.com/us/credit-cards/card/platinum/">Platinum</Link>: personalized eligibility and amount; issuer link only rather than guaranteed maximum.</li>
      </ul>
    </div>
  </details>;
}
