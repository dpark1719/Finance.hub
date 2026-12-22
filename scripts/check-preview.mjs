// Health-check public read-only routes using the real local build. No auth writes.
import assert from "node:assert/strict";
const origin = new URL(process.env.REVIEW_URL || "http://127.0.0.1:3001");
if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) throw Error("Use a loopback URL");
const check = async (path, validate, expected = 200) => {
  const start=Date.now();
  try {
    const res=await fetch(new URL(path,origin),{signal:AbortSignal.timeout(45_000),redirect:"error"});
    assert.equal(res.status,expected); const result=await validate(res);
    console.log(`PASS ${path} (${Date.now()-start}ms) ${result??""}`);
  } catch(e) {console.error(`FAIL ${path}: ${e.message}`);process.exitCode=1;}
};
for (const path of ["/","/stocks","/fx","/lifestyle","/credit-cards","/calculators","/flows","/rates","/savings","/polymarket"])
  await check(path, async r=>assert((await r.text()).includes("<html")));
const positive = x=>Number.isFinite(x)&&x>0;
await Promise.all([
  check("/api/report?symbol=Apple",async r=>{const j=await r.json();assert.equal(j.symbol,"AAPL");assert(positive(j.lastPrice));assert(j.metrics.length>=6);return `${j.symbol} ${j.composite?.grade??"ungraded"}`;}),
  check("/api/report?symbol=",async r=>assert((await r.json()).error),400),
  check("/api/chart?symbol=AAPL&range=3m",async r=>{const j=await r.json();assert(j.points.length>40);assert(j.points.every(p=>positive(p.c)));return j.points.length+" closes";}),
  check("/api/lifestyle?city=madison-wi&income=100000&household=1",async r=>{const {budget:b}=await r.json();assert(positive(b.afterEssentials));assert.equal(b.monthlyNet+b.shortfall,b.totalEssentials+b.discretionary+b.savingsCapacity);return "$"+b.savingsCapacity+" savings/month";}),
  check("/api/rates",async r=>{const j=await r.json();assert(Array.isArray(j.countries)&&j.countries.length);}),
  check("/api/savings",async r=>assert((await r.json()).length>0)),
  check("/api/fear-greed",async r=>{const j=await r.json();assert(Number.isInteger(j.score)&&j.score>=0&&j.score<=100);assert(Date.now()-Date.parse(j.asOf)<48*3600000);}),
  check("/api/flows",async r=>assert((await r.json()).length>0)),
  check("/api/polymarket-top",async r=>assert(Array.isArray((await r.json()).markets))),
]);
