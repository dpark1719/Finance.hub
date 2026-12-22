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
