import {describe,it,expect} from "vitest";
import {cardTransfer,cardTransferTags,cardTransferSearchText,TRANSFER_PROGRAMS} from "./card-transfers";
describe("card travel partner eligibility",()=>{
 it("separates Chase direct transfers, conditional pooling and nontransferable Ink Premier",()=>{
  const sapphire=cardTransfer({issuer:"Chase",name:"Sapphire Preferred"});
  expect(sapphire.kind).toBe("direct");
  expect(sapphire.note).toContain("Hyatt 4:3");
  expect(cardTransferTags(sapphire)).toEqual(expect.arrayContaining(["Star Alliance","SkyTeam","oneworld","World of Hyatt"]));
  expect(cardTransfer({issuer:"Chase",name:"Freedom Unlimited"}).kind).toBe("pool");
  expect(cardTransfer({issuer:"Chase",name:"Ink Business Premier"}).partners).toHaveLength(0);
 });
 it("does not attribute bank partners to co-branded cards",()=>{
  const united=cardTransfer({issuer:"Chase",name:"United Explorer"});
  expect(united.kind).toBe("loyalty");
  expect(cardTransferTags(united)).toEqual(["Star Alliance"]);
  expect(united.partners.map(p=>p.name)).toEqual(["United MileagePlus"]);
  const delta=cardTransfer({issuer:"American Express",name:"Delta SkyMiles Gold"});
  expect(cardTransferTags(delta)).toEqual(["SkyTeam"]);
  expect(cardTransfer({issuer:"American Express",name:"Blue Cash Everyday"}).kind).toBe("none");
 });
 it("uses current Citi eligibility instead of assuming all cards have the same rates",()=>{
  const c=cardTransfer({issuer:"Citi",name:"Double Cash"});
  expect(c.kind).toBe("direct");
  expect(c.note).toContain("reduced ratios");
  expect(c.partners.some(p=>p.name==="American AAdvantage")).toBe(true);
  expect(cardTransfer({issuer:"Citi",name:"AT&T Points Plus"}).partners.some(p=>p.name==="American AAdvantage")).toBe(false);
 });
 it("resolves Bilt, Amex and Venture hotel tags and searchable airline names",()=>{
  expect(cardTransferTags(cardTransfer({issuer:"Wells Fargo",name:"Bilt Blue"}))).toContain("World of Hyatt");
  expect(cardTransferSearchText(cardTransfer({issuer:"American Express",name:"Blue Business Plus"}))).toContain("ana mileage club");
  expect(cardTransferTags(cardTransfer({issuer:"Capital One",name:"Venture X"}))).not.toContain("World of Hyatt");
  expect(TRANSFER_PROGRAMS.amex.partners).toHaveLength(21);
 });
});
