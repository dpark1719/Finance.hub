import {describe,it,expect} from "vitest";
import {cardTransfer,cardTransferTags,cardTransferSearchText,TRANSFER_PROGRAMS,availableCardTags,matchesCardTags,issuerTag} from "./card-transfers";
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
 it("offers deduplicated tags from the current card catalog and searches visible eligibility labels",()=>{
  const cards=[{issuer:"Chase",name:"Sapphire Preferred"},{issuer:"Chase",name:"Freedom Unlimited"},{issuer:"Chase",name:"World of Hyatt"},{issuer:"American Express",name:"Blue Cash Everyday"}];
  const tags=availableCardTags(cards);
  expect(tags.filter(t=>t.id==="partner:World of Hyatt")).toHaveLength(1);
  expect(tags.map(t=>t.id)).toEqual(expect.arrayContaining(["status:direct","status:pool","status:loyalty","status:none","alliance:Star Alliance","partner:United MileagePlus","ecosystem:Chase Ultimate Rewards"]));
  expect(cardTransferSearchText(cardTransfer(cards[1]))).toContain("combine first");
 });
 it("combines partner/alliances with any selected eligibility type without attributing direct transfers to co-brands or pooled rewards",()=>{
  const sapphire=cardTransfer({issuer:"Chase",name:"Sapphire Preferred"});
  const freedom=cardTransfer({issuer:"Chase",name:"Freedom Unlimited"});
  const hyatt=cardTransfer({issuer:"Chase",name:"World of Hyatt"});
  const directHyatt=["status:direct","partner:World of Hyatt"];
  expect(matchesCardTags(sapphire,directHyatt)).toBe(true);
  expect(matchesCardTags(freedom,directHyatt)).toBe(false);
  expect(matchesCardTags(hyatt,directHyatt)).toBe(false);
  expect(matchesCardTags(freedom,[...directHyatt,"status:pool"])).toBe(true);
  expect(matchesCardTags(hyatt,["partner:World of Hyatt","alliance:Star Alliance"])).toBe(false);
  expect(matchesCardTags(sapphire,["partner:World of Hyatt","alliance:Star Alliance"])).toBe(true);
  expect(matchesCardTags(hyatt,[])).toBe(true);
 });
 it("includes every issuer, including banks with no direct transfer program, and supports issuer alternatives",()=>{
  const boa={issuer:"Bank of America",name:"Customized Cash Rewards"};
  const chase={issuer:"Chase",name:"Sapphire Preferred"};
  const tags=availableCardTags([boa,chase]);
  const tag=issuerTag(boa.issuer);
  expect(tag.label.toLowerCase()).toContain("boa");
  expect(tags).toContainEqual(tag);
  expect(matchesCardTags(cardTransfer(boa),[tag.id],boa.issuer)).toBe(true);
  expect(matchesCardTags(cardTransfer(chase),[tag.id],chase.issuer)).toBe(false);
  expect(matchesCardTags(cardTransfer(chase),[tag.id,issuerTag("Chase").id],chase.issuer)).toBe(true);
  expect(matchesCardTags(cardTransfer(boa),[tag.id,"status:direct"],boa.issuer)).toBe(false);
 });
 it("resolves Bilt, Amex and Venture hotel tags and searchable airline names",()=>{
  expect(cardTransferTags(cardTransfer({issuer:"Wells Fargo",name:"Bilt Blue"}))).toContain("World of Hyatt");
  expect(cardTransferSearchText(cardTransfer({issuer:"American Express",name:"Blue Business Plus"}))).toContain("ana mileage club");
  expect(cardTransferTags(cardTransfer({issuer:"Capital One",name:"Venture X"}))).not.toContain("World of Hyatt");
  expect(TRANSFER_PROGRAMS.amex.partners).toHaveLength(21);
 });
});
