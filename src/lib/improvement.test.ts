import { describe, expect, it } from "vitest";
import { equivalentSalary } from "./salary-equivalence";
import { CITIES, computeBudget } from "./lifestyle-data";
import { transferScenario } from "./fx-transfer";
const city = (id: string) => CITIES.find(c => c.id === id)!;
describe("Salary equivalence", () => {
  it("preserves the rounded post-essentials balance at the lowest whole-dollar salary", () => {
    const target = computeBudget(city("dallas"), 100000, 1).afterEssentials;
    const result = equivalentSalary(city("chicago"), 1, target)!;
    expect(result.salary).toBeGreaterThan(100000);
    expect(result.balance).toBeGreaterThanOrEqual(target);
    expect(computeBudget(city("chicago"), result.salary - 1, 1).afterEssentials).toBeLessThan(target);
  });
  it("avoids misleading missing tax, deficit, or invalid household estimates", () => {
    expect(equivalentSalary(city("newark-nj"), 1, 1000)).toBeNull();
    expect(equivalentSalary(city("dallas"), 1, -5)).toBeNull();
    expect(equivalentSalary(city("dallas"), 0, 1000)).toBeNull();
  });
});
describe("Transfer scenarios", () => {
  const rates = { spot: 150, low: 145, central: 150, high: 155 };
  it("subtracts fixed fee before haircut and computes scenarios in destination currency", () => {
    expect(transferScenario(1000, 10, 1, rates)).toMatchObject({now: 147015, low: 142114.5, central: 147015, high: 151915.5, downside: -4900.5, upside: 4900.5});
  });
  it("rejects invalid input rather than fabricating a quote", () => {
    expect(transferScenario(1000, 1000, 1, rates)).toBeNull();
    expect(transferScenario(1000, 10, 100, rates)).toBeNull();
    expect(transferScenario(1000, 10, 1, {...rates, low: NaN})).toBeNull();
  });
});

import { parseFearGreed } from "./fear-greed";
describe("Crypto sentiment", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const item = {value:"12", value_classification:"Extreme Fear", timestamp:String(Date.parse("2026-12-22")/1000)};
  it("parses a fresh source value with a date", () => {
    expect(parseFearGreed({data:[item]}, now)).toMatchObject({score:12, asOf:"2026-12-22T00:00:00.000Z"});
  });
  it("rejects stale, missing and out-of-range scores", () => {
    for (const value of [{...item,value:"101"},{...item,value:""},{...item,timestamp:"1234"},{...item,timestamp:String((now+3600000)/1000)}]) expect(()=>parseFearGreed({data:[value]},now)).toThrow();
  });
});

import { freshCache } from "./fresh-cache";
describe("Strict TTL cache", () => {
  it("coalesces concurrent loads and waits for fresh data at expiry", async () => {
    let now = 0, calls = 0;
    const cached = freshCache(async (key: string) => `${key}-${++calls}`, 1000, 2, () => now);
    expect(await Promise.all([cached("A"),cached("A")])).toEqual(["A-1","A-1"]);
    now=999; expect(await cached("A")).toBe("A-1");
    now=1000; expect(await cached("A")).toBe("A-2");
  });
  it("does not cache errors or leak expired data", async () => {
    let now=0, ready=true;
    const cached=freshCache<string,string>(async ()=>{if(!ready) throw Error("offline");return "ok"},1000,2,()=>now);
    expect(await cached("A")).toBe("ok");
    now=1000;ready=false;await expect(cached("A")).rejects.toThrow("offline");
    ready=true;expect(await cached("A")).toBe("ok");
  });
});

import { monthlySpendRequired } from "./card-offers";
import { compareDealerPrice } from "./car-comparison";
describe("Offer spending feasibility",()=>{
  it("uses the exact window and rounds up; unknown conditions stay unranked",()=>{
    expect(monthlySpendRequired({minimumSpend:4000,spendDays:90,linkOnly:null})).toBe(1333.34);
    expect(monthlySpendRequired({minimumSpend:0,spendDays:60,linkOnly:null})).toBe(0);
    expect(monthlySpendRequired({minimumSpend:4000,spendDays:null,linkOnly:null})).toBeNull();
    expect(monthlySpendRequired({minimumSpend:4000,spendDays:90,linkOnly:"verify issuer"})).toBeNull();
  });
});
describe("Dealer comparison",()=>{
  const car={id:"x",make:"Honda",model:"Civic",trim:"EX",year:2021,miles:50000,price:18000};
  it("compares only known trims, nearby years and similar mileage",()=>{
    const peers=[{...car,id:"1",price:20000},{...car,id:"2",price:19000},{...car,id:"3",price:21000},{...car,id:"4",price:1000,trim:"LX"},{...car,id:"5",price:1000,miles:100000},car];
    expect(compareDealerPrice(car,peers)).toMatchObject({samples:3,median:20000,difference:-2000});
    expect(compareDealerPrice({...car,trim:null},peers)).toBeNull();
    expect(compareDealerPrice(car,peers.slice(0,2))).toBeNull();
  });
});

import { gradeBacktest, GRADE_METHOD, type GradeSnapshot } from "./grade-backtest";
describe("Grade backtest methodology",()=>{
  const row=(day:number,price:number,method:unknown=GRADE_METHOD):GradeSnapshot=>({symbol:"AAPL",snapshot_date:new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10),composite_score:80,composite_grade:"B",last_price:price,metrics:{_methodology:method}});
  it("excludes overlapping windows and legacy starting grades",()=>{
    const result=gradeBacktest([row(0,100,"old"),row(1,100),row(2,100),row(31,110),row(32,110),row(61,121)],30);
    expect(result.buckets.B.sampleSize).toBe(2);
    expect(result.buckets.B.avgReturnPct).toBeCloseTo(10);
    expect(result.uniqueSymbols).toBe(1);
    expect(result.insufficientData).toBe(true);
  });
  it("never fabricates a return with missing future snapshots",()=>{
    expect(gradeBacktest([row(0,100),row(40,120)],30).totalSamples).toBe(0);
  });
});

import { expenditureBenchmark, getCategoryDetail } from './lifestyle-details';
import { evaluateFxQuote } from './fx-quotes';
describe('Lifestyle provenance',()=>{
 it('resolves actual HUD rent and utilities for Madison and verified grocery reference',()=>{
  const mad=city('madison-wi'), b=computeBudget(mad,100000,1), plan={...b,grossIncome:100000};
  const rent=getCategoryDetail('rent',mad,plan,1);expect(rent.items[0]).toMatchObject({price:'$1,482/mo'});expect(rent.items[1].price).toBe('$1,364/mo');
  expect(getCategoryDetail('food',mad,plan,1).items.some(x=>x.note?.includes('Pick ’n Save'))).toBe(true);
  expect(expenditureBenchmark(mad)).toMatchObject({area:'Midwest region',period:'2025',health:6917});
 });
 it('uses metro household observations when available, not fabricated international values',()=>{
  expect(expenditureBenchmark(city('chicago'))).toMatchObject({area:'Chicago metro',period:'2023–24',food:7148,health:7114});
  expect(expenditureBenchmark(city('tokyo'))).toBeNull();
 });
});
describe('All-in currency quotes',()=>{
 it('computes effective exchange rate and reference difference',()=>{
  const v=evaluateFxQuote(1000,148500,150)!;expect(v.effectiveRate).toBe(148.5);expect(v.difference).toBe(1500);expect(v.costPct).toBeCloseTo(1);
 });
 it('does not rank invalid offers or fake a benchmark',()=>{
  expect(evaluateFxQuote(0,150000,150)).toBeNull();expect(evaluateFxQuote(1000,0,150)).toBeNull();expect(evaluateFxQuote(1000,150000,null)).toMatchObject({effectiveRate:150,difference:null,costPct:null});
 });
});

import {buildExactCarsComSearchLink, buildSingleMarketplaceSearchLink, buildPeerMarketplaceSingleLink, defaultCraigslistSubdomainFromZip} from "./car-marketplace-links";
import {parseSearch} from "./car-search";
import {cardOffers} from "./card-offers";
describe("Specific inventory searches",()=>{
  it("preserves all exact numeric criteria instead of reverting to defaults",()=>{
    const q=parseSearch(new URLSearchParams({make:"Honda",model:"Civic",zip:"53703",yearMin:"2020",yearMax:"2021",priceMin:"10000",priceMax:"20000",maxMiles:"75000",radiusMiles:"25",condition:"used",fuel:"any"}))!;
    expect(q).toBeTruthy();
    const p=new URL(buildExactCarsComSearchLink(q).href).searchParams;
    expect(Object.fromEntries(p)).toMatchObject({"makes[]":"honda","models[]":"honda-civic",year_min:"2020",year_max:"2021",price_min:"10000",price_max:"20000",mileage_max:"75000",maximum_distance:"25",zip:"53703",stock_type:"used"});
  });
  it("uses Cars.com canonical make/model identifiers, not hyphenized display names",()=>{
    const base={zip:"53703",yearMin:2018,yearMax:2022,priceMin:10000,priceMax:25000,maxMiles:100000,radiusMiles:50,condition:"used",fuel:"any"} as const;
    for(const [make,model,makeId,modelId] of [
      ["Honda","CR-V","honda","honda-cr_v"],
      ["Honda","Civic Si","honda","honda-civic_si"],
      ["Mercedes-Benz","C-Class","mercedes_benz","mercedes_benz-c_class"],
      ["Tesla","Model 3","tesla","tesla-model_3"],
      ["Lexus","ES 300h","lexus","lexus-es_300h"],
      ["Lexus","NX 450h+","lexus","lexus-nx_450h_plus"],
      ["Honda","CRV","honda","honda-cr_v"],
      ["Ford","F-150","ford","ford-f_150"],
      ["Ford","Ford F-150","ford","ford-f_150"],
    ]) {
      const p=new URL(buildExactCarsComSearchLink({...base,make,model}).href).searchParams;
      expect(p.get("makes[]")).toBe(makeId);
      expect(p.get("models[]")).toBe(modelId);
    }
    const p=new URL(buildExactCarsComSearchLink({...base,make:"Mazda",model:"Mazda3 Hatchback"}).href).searchParams;
    expect(p.get("models[]")).toBe("mazda-mazda3");
    expect(p.get("body_style_slugs[]")).toBe("hatchback");
    const family=new URL(buildExactCarsComSearchLink({...base,make:"Lexus",model:"ES"}).href).searchParams;
    expect(family.getAll("models[]")).toEqual(["lexus-es_300","lexus-es_300h","lexus-es_330","lexus-es_350"]);
    const row=new URL(buildSingleMarketplaceSearchLink("carscom",{make:"Honda",model:"CR-V",zip:"53703",yearMin:2018,yearMax:2022,maxPrice:25000,rowIsUsed:true,fuel:"gas",primaryBodyType:"suv",estimatedPriceMin:15000,estimatedPriceMax:24000}).href).searchParams;
    expect(row.get("models[]")).toBe("honda-cr_v");
  });
  it("uses Madison instead of LA and structured Craigslist year fields",()=>{
    expect(defaultCraigslistSubdomainFromZip("53703")).toBe("madison");
    const u=new URL(buildPeerMarketplaceSingleLink("craigslist",{make:"Honda",model:"Civic",yearMin:2020,yearMax:2021,maxPrice:20000,estimatedPriceMin:17000,estimatedPriceMax:21000,craigslistSubdomain:"madison",rowIsUsed:true,fuel:"gas",primaryBodyType:"sedan"}).href);
    expect(u.hostname).toBe("madison.craigslist.org");
    expect(u.searchParams.get("query")).toBe("Honda Civic");
    expect(u.searchParams.get("min_auto_year")).toBe("2020");
    expect(u.searchParams.get("max_auto_year")).toBe("2021");
    expect(u.searchParams.get("max_price")).toBe("20000");
  });
});
it("quarantines dated conflicting Savor and personalized Amex bonuses",()=>{
  const card={cardId:"a",name:"Savor",issuer:"CAPITAL_ONE",url:"https://example.com/card",annualFee:0,currency:"USD",offers:[{spend:500,days:90,amount:[{amount:250}]}]};
  expect(cardOffers([card],"2026-12-21")[0].linkOnly).toBeTruthy();
  expect(cardOffers([{...card,name:"Gold",issuer:"AMERICAN_EXPRESS"}],"2026-12-21")[0].linkOnly).toBeTruthy();
});

import {rankDailyMovers,assessCatalyst} from "./mover-news";
describe("Daily market catalysts",()=>{
 it("excludes stale and missing quotes, ranks by regular-session return",()=>{
   const t=Date.parse("2026-12-21T21:00:00Z")/1000, leaf=(searchSymbol:string,changePct:number,marketTime=t)=>({searchSymbol,changePct,marketTime});
   const r=rankDailyMovers([{children:[leaf("A",3),leaf("B",5),leaf("C",-4),leaf("D",-8),leaf("STALE",50,t-86400)]}],t*1000+3600);
   expect(r.gainers.map(x=>x.searchSymbol)).toEqual(["B","A"]); expect(r.losers.map(x=>x.searchSymbol)).toEqual(["D","C"]);expect(r.coverage).toBe(4);
 });
 it("requires matching direction and timing and counts separate headlines",()=>{
   const t=Date.parse("2026-12-21T21:00:00Z")/1000,n=(headline:string,source:string,datetime=t)=>({headline,source,datetime,url:"https://example.com/news/"+source});
   const r=assessCatalyst([n("Shares jump after earnings beat","A"),n("Stock gains following earnings results","B"),n("Shares plunge after guidance cut","C"),n("Stock surges after earnings release","D",t+7200)],t,"up");
   expect(r).toMatchObject({theme:"Earnings or financial results",sourceCount:2});
   expect(assessCatalyst([n("Earnings announcement is next week","A")],t,"up").theme).toBeNull();
 });
});

import {getNeighborhoodRents} from "./neighborhood-rents-server";
import {neighborhoodRentEstimate} from "./neighborhood-rents";
import {planBudget} from "./budget-plan";
describe("Neighborhood rent benchmarks",()=>{
 it("uses same-month observed ZIP and city rents to adjust a modeled bedroom rent",()=>{
  const s=getNeighborhoodRents(city("madison-wi"));
  expect(s.date).toBe("2026-11-30");expect(s.cityRent).toBe(2006);
  expect(s.options.find(x=>x.zip==="53703")).toMatchObject({marketRent:2083,label:"Downtown / Willy Street (example ZIP)"});
  const estimate=neighborhoodRentEstimate(1364,s,"53703")!;
  expect(estimate.estimatedRent).toBe(Math.round(1364*2083/2006));
  expect(neighborhoodRentEstimate(1364,s,"53704")?.estimatedRent).toBeLessThan(1364);
 });
 it("never applies a ZIP outside the selected city or fabricates international data",()=>{
  expect(neighborhoodRentEstimate(1000,getNeighborhoodRents(city("madison-wi")),"60657")).toBeNull();
  expect(getNeighborhoodRents(city("tokyo")).options).toEqual([]);
  expect(neighborhoodRentEstimate(1000,{cityId:"x",date:"2026-11-30",cityRent:null,options:[{zip:"00001",marketRent:2000}]},"00001")).toBeNull();
 });
 it("manual rent overrides beat the neighborhood estimate",()=>{
  const b=computeBudget(city("madison-wi"),100000,1);
  const rent=neighborhoodRentEstimate(b.rent,getNeighborhoodRents(city("madison-wi")),"53703")!.estimatedRent;
  expect(planBudget({...b,rent},{rent:999}).rent).toBe(999);
 });
});

import {neighborhoodPlaceholder,neighborhoodNameExamples} from "./neighborhood-rents";
it("generates city-specific examples and avoids stale previous-city suggestions",()=>{
 const mad=getNeighborhoodRents(city("madison-wi"));
 expect(neighborhoodPlaceholder("madison-wi","Madison",mad)).toContain("Downtown");
 expect(neighborhoodPlaceholder("chicago","Chicago",getNeighborhoodRents(city("chicago")))).toContain("Lakeview East");
 expect(neighborhoodPlaceholder("tokyo","Tokyo",mad)).toBe("e.g. Shinjuku, Shibuya, Nakameguro");
 expect(neighborhoodPlaceholder("unmapped","Unmapped City",mad)).toBe("Neighborhood in Unmapped City");
 expect(neighborhoodNameExamples("seoul",null).names).toContain("Gangnam");
 expect(getNeighborhoodRents(city("nyc")).options.length).toBeGreaterThan(100);
});

import {normalizeWiseQuote,validWiseAmount} from "./wise-quotes";
describe("Wise public estimates",()=>{
 const now=Date.parse("2026-12-22T03:58:30Z");
 const method={payIn:"BANK_TRANSFER",payOut:"BANK_TRANSFER",disabled:false,sourceCurrency:"USD",targetCurrency:"JPY",sourceAmount:1000,targetAmount:159803,price:{total:{value:{amount:11.67,currency:"USD"}}}};
 const raw={sourceCurrency:"USD",targetCurrency:"JPY",sourceAmount:1000,rate:161.69,createdTime:"2026-12-22T03:58:04Z",expirationTime:"2026-12-22T04:28:04Z",rateExpirationTime:"2026-12-22T22:59:59Z",paymentOptions:[method,{...method,payIn:"BALANCE",disabled:true,targetAmount:160891,price:{total:{value:{amount:4.94,currency:"USD"}}}}]};
 it("uses the provider's actual total fee and net payout, and flags disabled funding",()=>{
  expect(normalizeWiseQuote(raw,"USD","JPY",1000,now)?.methods).toEqual([{method:"BANK_TRANSFER",fee:11.67,received:159803,available:true},{method:"BALANCE",fee:4.94,received:160891,available:false}]);
 });
 it("rejects stale quotes, mismatched amounts, and nonmatching fee currencies",()=>{
  expect(normalizeWiseQuote(raw,"USD","JPY",1000,now+180000)).toBeNull();
  expect(normalizeWiseQuote(raw,"USD","JPY",500,now)).toBeNull();
  expect(normalizeWiseQuote({...raw,paymentOptions:[{...method,price:{total:{value:{amount:11.67,currency:"JPY"}}}}]},"USD","JPY",1000,now)).toBeNull();
  expect(validWiseAmount("JPY",1.5)).toBe(false);expect(validWiseAmount("USD",1.5)).toBe(true);
 });
});

import {parseRakutenCardOffers,rakutenSnapshot} from "./rakuten-card-offers";
describe("Rakuten card application portal",()=>{
 const listing=(slug:string,reward:string)=>`<a href="https://www.rakuten.com/shop/${slug}" role="group"><span>${reward}</span><span>was $50</span></a>`;
 it("extracts the current advertised amounts and preserves up-to terms",()=>{
  const html=listing("citistrataelitecard","$325 Cash Back")+listing("chasefreedomunlimited","Up to $100 Cash Back")+listing("sofi","$500 Cash Back");
  expect(parseRakutenCardOffers(html).map(o=>({slug:o.slug,amount:o.amount,upTo:o.upTo}))).toEqual([{slug:"citistrataelitecard",amount:325,upTo:false},{slug:"chasefreedomunlimited",amount:100,upTo:true}]);
 });
 it("deduplicates identical offers and rejects conflicting prices",()=>{
  expect(parseRakutenCardOffers(listing("citidoublecashcard","$255 Cash Back").repeat(2))).toHaveLength(1);
  expect(parseRakutenCardOffers(listing("citidoublecashcard","$255 Cash Back")+listing("citidoublecashcard","$50 Cash Back"))).toHaveLength(0);
  expect(rakutenSnapshot()).toHaveLength(9);
 });
});

import {referralForCard} from "./card-referrals";
import {rakutenOfferForCard} from "./rakuten-card-offers";
it("attaches referral and portal awards only to matching card products",()=>{
 const freedom={issuer:"Chase",name:"Freedom Unlimited",isBusinessCard:false};
 expect(referralForCard(freedom)).toMatchObject({amount:"$50",cap:"$500/year"});
 expect(rakutenOfferForCard(rakutenSnapshot(),freedom)).toMatchObject({amount:100,upTo:true});
 const premium={issuer:"Bank of America",name:"Premium Rewards",isBusinessCard:false};
 expect(rakutenOfferForCard(rakutenSnapshot(),premium)).toMatchObject({amount:285});
 expect(rakutenOfferForCard(rakutenSnapshot(),{...premium,name:"Premium Rewards Elite"})).toBeNull();
 expect(rakutenOfferForCard(rakutenSnapshot(),{...premium,isBusinessCard:true})).toBeNull();
 expect(referralForCard({issuer:"Citi",name:"Strata Premier",isBusinessCard:false})).toBeNull();
 expect(referralForCard({issuer:"Chase",name:"Sapphire Reserve Business",isBusinessCard:true})).toBeNull();
});

import { resolveNeighborhoodZip } from "./neighborhood-rents";
import { internationalNeighborhoodBenchmark } from "./international-neighborhood-rents";
it("matches typed named areas and exact ZIPs without guessing ambiguous names",()=>{
 const mad=getNeighborhoodRents(city("madison-wi"));
 expect(resolveNeighborhoodZip(mad,"  Willy Street ")).toBe("53703");
 expect(resolveNeighborhoodZip(mad,"near west")).toBe("");
 expect(resolveNeighborhoodZip(mad,"53704")).toBe("53704");
 expect(resolveNeighborhoodZip(mad,"Shinjuku")).toBe("");
 expect(resolveNeighborhoodZip(getNeighborhoodRents(city("nyc")),"Williamsburg")).toBe("11211");
 expect(resolveNeighborhoodZip(getNeighborhoodRents(city("sf")),"Mission District")).toBe("94110");
});
it("uses verified district benchmark ratios for supported international areas only",()=>{
 const shibuya=internationalNeighborhoodBenchmark("tokyo","Shibuya-ku",1)!;
 const meguro=internationalNeighborhoodBenchmark("tokyo","Nakameguro",1)!;
 expect(shibuya.ratio).toBeGreaterThan(1);
 expect(meguro.area).toBe("Meguro ward");
 expect(internationalNeighborhoodBenchmark("tokyo","Adachi",1)!.ratio).toBeLessThan(1);
 expect(internationalNeighborhoodBenchmark("seoul","Gangnam",1)!.ratio).toBeCloseTo(970000/700000);
 expect(internationalNeighborhoodBenchmark("seoul","Hongdae",1)!.ratio).toBe(1.08);
 expect(internationalNeighborhoodBenchmark("seoul","Gangnam",4)).toBeNull();
 expect(internationalNeighborhoodBenchmark("paris","Shibuya",1)).toBeNull();
});
