import {describe,it,expect} from "vitest";
import {qualifyListings,marketcheckParams,nationwidePriceReference,parseSearch} from "./marketcheck";
import {buildExactMarketplaceLinks} from "./car-marketplace-links";
import {kbbResearchLink} from "./car-price-reference";
const q=parseSearch(new URLSearchParams("make=lexus&model=es300h&zip=53703&yearMin=2016&yearMax=2020&priceMin=1000&priceMax=37500&maxMiles=100000&radiusMiles=200&condition=used&fuel=hybrid"))!;
const now=Date.parse("2026-12-22T04:00:00Z");
const row={id:"a",vin:"a",build:{make:"Lexus",model:"ES",trim:"300h",year:2019,powertrain_type:"HEV",fuel_type:"Electric / Unleaded"},price:23995,miles:92020,dist:93.7,inventory_type:"used",last_seen_at:now/1000-3600,vdp_url:"https://dealer.example/car"};
describe("Lexus variant and current market estimates",()=>{
 it("canonicalizes shorthand and uses provider model family, normalized fuel, and 100 mile radius limit",()=>{
  expect(q.model).toBe("ES 300h");
  const p=marketcheckParams(q,true);
  expect(p.get("model")).toBe("ES");
  expect(p.get("powertrain_type")).toBe("HEV");
  expect(p.get("radius")).toBe("100");
  const n=marketcheckParams(q,false);expect(n.has("zip")).toBe(false);expect(n.has("radius")).toBe(false);
 });
 it("keeps requested trim and rejects incorrect fuel and out-of-radius cars",()=>{
  const local={...q,radiusMiles:100};
  expect(qualifyListings([row],local,now)).toHaveLength(1);
  for(const r of [{...row,dist:101},{...row,build:{...row.build,trim:"350"}},{...row,build:{...row.build,powertrain_type:"Combustion"}}])expect(qualifyListings([r],local,now)).toEqual([]);
 });
 it("nationwide reference ignores distance only and deduplicates exact verified listings",()=>{
  const rows=[{...row,dist:undefined},{...row,id:"b",vin:"b",price:22000,dist:undefined},{...row,id:"c",vin:"c",price:25000,dist:undefined},{...row,id:"dup",price:10000},{...row,id:"bad",vin:"bad",build:{...row.build,trim:"350"},price:3000}];
  expect(nationwidePriceReference(rows,q,now)).toMatchObject({n:3,median:23995,low:22000,high:25000});
 });
 it("links the exact marketplace model and flags CarGurus trim selection",()=>{
  const [cars,at,cg]=buildExactMarketplaceLinks(q);
  expect(new URL(cars.href).searchParams.get("models[]")).toBe("lexus-es_300h");
  expect(new URL(at.href).pathname).toContain("lexus/es-300h");
  expect(cg.note).toContain("Select ES 300h trim");
  expect(kbbResearchLink(q.make,q.model,2018)).toBe("https://www.kbb.com/lexus/es/2018/");
 });
});
