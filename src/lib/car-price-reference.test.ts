import {describe,it,expect} from "vitest";
import {buildExactMarketplaceLinks,buildExactCarGurusLink} from "./car-marketplace-links";
import {modeledVehicleReference,listingReference,kbbResearchLink} from "./car-price-reference";
import type {ListingSearchParams} from "./car-search";
const q:ListingSearchParams={make:"Honda",model:"CR-V",zip:"53703",yearMin:2018,yearMax:2022,priceMin:10000,priceMax:25000,maxMiles:100000,radiusMiles:50,condition:"used",fuel:"any"};
describe("marketplace filters and price reference",()=>{
 it("uses verified CarGurus model path and retains numeric filters",()=>{
  const [cars,at,cg]=buildExactMarketplaceLinks(q).map(x=>new URL(x.href));
  expect(cars.searchParams.get("models[]")).toBe("honda-cr_v");
  expect(at.pathname).toContain("/honda/cr-v");
  expect(at.searchParams.get("maxMileage")).toBe("100000");
  expect(cg.searchParams.get("makeModelTrimPaths")).toBe("m6,m6/d589");
  for(const key of ["startYear","endYear","minPrice","maxPrice","maxMileage"])expect(cg.searchParams.get(key)).toBe(at.searchParams.get(key));
  expect(cg.searchParams.get("distance")).toBe("50");
 });
 it("warns when model ID is not verified instead of guessing",()=>{
  const cg=buildExactCarGurusLink({...q,model:"Unmapped"});
  expect(cg.note).toContain("Select make and model manually");
  expect(new URL(cg.href).searchParams.has("makeModelTrimPaths")).toBe(false);
 });
 it("provides model-based range and ignores the budget cap in valuation",()=>{
  const ref=modeledVehicleReference(q,2026)!;
  expect(ref.low).toBeLessThan(ref.high);
  expect(modeledVehicleReference({...q,priceMax:10001},2026)).toEqual(ref);
  expect(modeledVehicleReference({...q,model:"Not In Catalog"},2026)).toBeNull();
 });
 it("uses observed median only with three valid prices and links out for KBB",()=>{
  expect(listingReference([20000,10000,15000])?.median).toBe(15000);
  expect(listingReference([10000,12000])).toBeNull();
  expect(kbbResearchLink("Honda","CR-V",2020)).toBe("https://www.kbb.com/honda/cr-v/2020/");
 });
});
