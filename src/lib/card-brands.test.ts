import {describe,it,expect} from "vitest";
import {existsSync} from "node:fs";
import {canonicalIssuer,canonicalNetwork,issuerMatchesQuery,brandIcon,ISSUER_ALIASES} from "./card-brands";
import {cardOffers} from "./card-offers";
import {cardTransfer,issuerTag,matchesCardTags} from "./card-transfers";

describe("card branding",()=>{
 it("normalizes all 18 observed live feed issuers without mis-capitalizing abbreviations",()=>{
  const input=["CHASE","AMERICAN_EXPRESS","BARCLAYS","US_BANK","BANK_OF_AMERICA","WELLS_FARGO","CITI","CAPITAL_ONE","SYNCHRONY","FIRST","FNBO","PENFED","COMENITY","PNC","TD","BREX","DISCOVER","WEB_BANK"];
  expect(input.map(x=>canonicalIssuer(x))).toEqual(["Chase","American Express","Barclays","U.S. Bank","Bank of America","Wells Fargo","Citi","Capital One","Synchrony","First (feed label)","FNBO","PenFed","Comenity","PNC","TD","Brex","Discover","WebBank"]);
  expect(canonicalNetwork("MASTERCARD")).toBe("Mastercard");
  expect(canonicalNetwork("AMEX")).toBe("American Express");
 });
 it("supports issuer acronym searches and deduplicates aliases in tags",()=>{
  for(const [issuer,alias] of [["American Express","amex"],["Bank of America","boa"],["U.S. Bank","us bank"],["FNBO","First National Bank of Omaha"],["PNC","pnc bank"]]) {
   expect(issuerMatchesQuery(issuer,alias)).toBe(true);
   expect(issuerTag(issuer).id).toBe(issuerTag(alias).id);
  }
 });
 it("corrects ambiguous FIRST identities without losing loyalty eligibility",()=>{
  const ana={issuer:"FIRST",name:"ANA Card USA Plus"};
  const qatar={issuer:"FIRST",name:"Cardless Qatar Infinite"};
  expect(canonicalIssuer(ana.issuer,ana.name)).toBe("FNBO");
  expect(canonicalIssuer(qatar.issuer,qatar.name)).toBe("First Electronic Bank");
  expect(cardTransfer(ana).partners[0].name).toBe("ANA Mileage Club");
  expect(cardTransfer(qatar).partners[0].name).toBe("Qatar Airways Privilege Club");
  expect(matchesCardTags(cardTransfer({issuer:"AMEX",name:"Gold"}),[issuerTag("American Express").id],"AMEX")).toBe(true);
 });
 it("normalizes at the actual API feed parser, preserving product and network",()=>{
  const raw={cardId:"pnc-example",name:"Cash Rewards Visa",issuer:"PNC",network:"VISA",url:"https://www.pnc.com/",currency:"USD",annualFee:0,offers:[{spend:1000,days:90,amount:[{amount:200}]}]};
  expect(cardOffers([raw],"2026-12-22")[0]).toMatchObject({id:raw.cardId,issuer:"PNC",name:raw.name,network:"Visa"});
 });
 it("uses only available local marks with honest unbranded fallback",()=>{
  const labels=[...Object.keys(ISSUER_ALIASES),"Bilt","Rakuten","Star Alliance","oneworld","SkyTeam"];
  for(const label of labels){const icon=brandIcon(label);if(icon)expect(existsSync("public"+icon),label).toBe(true);}
  expect(brandIcon("PNC")).toBe("/brands/pnc.png");
  expect(brandIcon("Never heard of this issuer")).toBeUndefined();
 });
});
