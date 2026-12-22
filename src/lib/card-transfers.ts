import type { CreditCardDto } from "./card-offers";
import {canonicalIssuer} from "./card-brands";

export const TRANSFERS_CHECKED = "2026-12-21";
export type Alliance = "Star Alliance" | "oneworld" | "SkyTeam";
export type Partner = { name: string; type: "airline" | "hotel" | "other"; alliance?: Alliance; ratio?: string };
const a = (name:string, alliance?:Alliance, ratio?:string):Partner=>({name,type:"airline",alliance,ratio});
const h = (name:string, ratio?:string):Partner=>({name,type:"hotel",ratio});
const o = (name:string, ratio?:string):Partner=>({name,type:"other",ratio});
const star="Star Alliance", one="oneworld", sky="SkyTeam";
export type TransferProgram={name:string;source:string;partners:Partner[];note:string};
export const TRANSFER_PROGRAMS:Record<string,TransferProgram>={
 chase:{name:"Chase Ultimate Rewards",source:"https://www.chase.com/personal/credit-cards/education/basics/how-to-transfer-chase-ultimate-rewards-points",note:"Only transfer-enabled Sapphire and Ink cards; eligible Freedom/Ink cash-back points may be combined first. Hyatt is 4:3 on Sapphire Preferred and Ink Business Preferred since Oct. 1, 2026; verify your card’s rate. Other ratios vary.",partners:[
  a("Aer Lingus AerClub"),a("British Airways Club",one),a("Flying Blue",sky),a("Iberia Club",one),a("JetBlue TrueBlue"),a("Singapore KrisFlyer",star),a("Southwest Rapid Rewards"),a("United MileagePlus",star),a("Virgin Atlantic Flying Club",sky),a("Air Canada Aeroplan",star),h("IHG One Rewards"),h("Marriott Bonvoy"),h("World of Hyatt"),h("Wyndham Rewards")
 ]},
 amex:{name:"Amex Membership Rewards",source:"https://global.americanexpress.com/rewards/transfer/",note:"Eligible Membership Rewards cards only. Ratios below are standard public US rates; domestic airline transfers may incur an excise-tax offset fee. Co-branded cards are not Membership Rewards cards.",partners:[
  a("Aer Lingus AerClub",undefined,"1:1"),a("Aeromexico Rewards",sky,"1:1.6"),a("Air Canada Aeroplan",star,"1:1"),a("Flying Blue",sky,"1:1"),a("ANA Mileage Club",star,"1:1"),a("Avianca LifeMiles",star,"1:1"),a("Cathay Pacific Asia Miles",one,"1:0.8"),a("Delta SkyMiles",sky,"1:1"),a("Emirates Skywards",undefined,"1:0.8"),a("Iberia Club",one,"1:1"),a("JetBlue TrueBlue",undefined,"1:0.8"),a("Qantas Frequent Flyer",one,"1:1"),a("Qatar Airways Privilege Club",one,"1:1"),a("Singapore KrisFlyer",star,"1:1"),a("British Airways Club",one,"1:1"),a("Virgin Atlantic Flying Club",sky,"1:1"),h("Choice Privileges","1:1"),h("Hilton Honors","1:2"),h("Marriott Bonvoy","1:1"),h("Leaders Club","1:0.25"),o("Fanatics FanCash","1,000:10")
 ]},
 capital:{name:"Capital One Miles",source:"https://www.capitalone.com/learn-grow/money-management/venture-miles-transfer-partnerships/",note:"Published ratios from Capital One’s November 2026 list; eligible miles cards, not all Capital One products.",partners:[
  a("Aeromexico Rewards",sky,"1:1"),a("Air Canada Aeroplan",star,"1:1"),a("Avianca LifeMiles",star,"1:1"),a("British Airways Club",one,"1:1"),a("Cathay Pacific Asia Miles",one,"1:1"),a("Etihad Guest",undefined,"1:1"),a("Finnair Plus",one,"1:1"),a("Flying Blue",sky,"1:1"),a("Qantas Frequent Flyer",one,"1:1"),a("Qatar Airways Privilege Club",one,"1:1"),a("Singapore KrisFlyer",star,"1:1"),a("TAP Miles&Go",star,"1:1"),a("Turkish Miles&Smiles",star,"1:1"),a("Virgin Red",undefined,"1:1"),a("Copa ConnectMiles",star,"2:1.5"),a("Emirates Skywards",undefined,"2:1.5"),a("EVA Air Infinity MileageLands",star,"2:1.5"),a("Japan Airlines Mileage Bank",one,"2:1.5"),a("JetBlue TrueBlue",undefined,"5:3"),h("Choice Privileges","1:1"),h("Wyndham Rewards","1:1"),h("I Prefer","1:2"),h("Accor ALL","2:1")
 ]},
 citi:{name:"Citi ThankYou Rewards",source:"https://www.thankyou.com/transfer",note:"The current public Points Transfer terms include Strata, Double Cash and Custom Cash. Rates depend on the card; no-fee products may receive reduced rates. AT&T Points Plus alone cannot transfer to AAdvantage. Check your signed-in rate before transferring.",partners:[
  a("American AAdvantage",one),a("Avianca LifeMiles",star),a("Cathay Pacific Asia Miles",one),a("Copa ConnectMiles",star),a("Emirates Skywards"),a("Etihad Guest"),a("EVA Air Infinity MileageLands",star),a("Flying Blue",sky),a("Japan Airlines Mileage Bank",one),a("Qantas Frequent Flyer",one),a("Qatar Airways Privilege Club",one),a("Singapore KrisFlyer",star),a("Thai Royal Orchid Plus",star),a("JetBlue TrueBlue"),a("Turkish Miles&Smiles",star),a("Virgin Atlantic Flying Club",sky),a("Virgin Red"),h("Accor ALL"),h("Choice Privileges"),h("Leaders Club"),h("I Prefer"),h("Wyndham Rewards")
 ]},
 wells:{name:"Wells Fargo Rewards",source:"https://www.wellsfargo.com/rewards/",note:"Autograph and Autograph Journey earn transferable points. Public issuer announcements confirm the listed partners; rates and availability can change. Cash-back and co-branded products do not automatically qualify.",partners:[
  a("Aer Lingus AerClub"),a("British Airways Club",one),a("Iberia Club",one),a("Flying Blue",sky),a("Avianca LifeMiles",star),a("JetBlue TrueBlue",undefined,"1:1"),a("Cathay Pacific Asia Miles",one,"1:1"),a("Virgin Atlantic Flying Club / Virgin Red",sky,"1:1"),h("Choice Privileges"),h("Wyndham Rewards","1:2")
 ]},
 bilt:{name:"Bilt Rewards",source:"https://support.biltrewards.com/hc/en-us/articles/19086448638989-Bilt-s-Transfer-Partners",note:"Bilt members can transfer earned Bilt Points, not Bilt Cash. Blue-status minimum 2,000 points; Silver/Gold/Platinum minimum 1,000. Source updated Dec. 10, 2026.",partners:[
  a("Atmos Rewards (Alaska/Hawaiian)",one,"1:1"),a("Avianca LifeMiles",star,"1:1"),a("United MileagePlus",star,"1:1"),a("JetBlue TrueBlue",undefined,"1:1"),a("Flying Blue",sky,"1:1"),a("Virgin Red",undefined,"1:1"),a("Virgin Atlantic Flying Club",sky,"1:1"),a("Emirates Skywards",undefined,"1:1"),a("British Airways Club",one,"1:1"),a("Cathay Pacific Asia Miles",one,"1:1"),a("Turkish Miles&Smiles",star,"1:1"),a("Aer Lingus AerClub",undefined,"1:1"),a("Iberia Club",one,"1:1"),a("Air Canada Aeroplan",star,"1:1"),a("TAP Miles&Go",star,"1:1"),a("Southwest Rapid Rewards",undefined,"1:1"),a("Japan Airlines Mileage Bank",one,"1:1"),a("Qatar Airways Privilege Club",one,"1:1"),a("Etihad Guest",undefined,"1:1"),a("Lufthansa Miles & More",star,"1:1"),h("Hilton Honors","1:1"),h("Marriott Bonvoy","1:1"),h("World of Hyatt","1:1"),h("IHG One Rewards","1:1"),h("Accor ALL","3:2"),h("Wyndham Rewards","1:1"),h("I Prefer","1:2"),o("Amtrak Guest Rewards","2:1")
 ]},
};

export const ALLIANCES:{name:Alliance;source:string;example:string;meaning:string}[]=[
 {name:star,source:"https://www.staralliance.com/en/members",example:"United · Air Canada · ANA · Lufthansa · Singapore · EVA",meaning:"Transfer to Aeroplan or MileagePlus, for example, then check award seats offered by partner airlines."},
 {name:one,source:"https://www.oneworld.com/members",example:"American · Japan Airlines · Qatar · Cathay · British Airways · Alaska/Hawaiian",meaning:"Transfer to a participating Avios or other member program and book eligible partner flights."},
 {name:sky,source:"https://www.skyteam.com/en/about",example:"Delta · Air France/KLM · Korean Air · Virgin Atlantic · Aeromexico",meaning:"Flying Blue or another participating program may offer award space on fellow members."}
];

type CardIdentity=Pick<CreditCardDto,"name"|"issuer">;
export type CardTransfer={kind:"direct"|"pool"|"loyalty"|"none";label:string;partners:Partner[];note:string;source?:string};
function ecosystem(id:string,kind:"direct"|"pool",note:string,exclude:string[]=[]):CardTransfer {
 const p=TRANSFER_PROGRAMS[id];
 return {kind,label:p.name,partners:p.partners.filter(x=>!exclude.includes(x.name)),note,source:p.source};
}
const loyalty=(partner:Partner):CardTransfer=>({kind:"loyalty",label:partner.name,partners:[partner],note:"Earns this program’s currency directly, not flexible bank points. Partner award redemptions depend on the loyalty program; no general issuer-transfer access."});
export function cardTransfer(card:CardIdentity):CardTransfer {
 const {name}=card;
 const issuer=canonicalIssuer(card.issuer,name);
 if(issuer==="Chase"){
  if(["Sapphire Preferred","Sapphire Reserve","Sapphire Reserve Business","Ink Business Preferred"].includes(name)){
   return ecosystem("chase","direct",["Sapphire Preferred","Ink Business Preferred"].includes(name)?"Direct transfer · Hyatt 4:3 (10/1/26 onward); other rates vary.":"Direct transfer · verify current program rate.");
  }
  if(["Freedom Flex","Freedom Unlimited","Freedom Rise","Ink Business Cash","Ink Business Unlimited"].includes(name))return ecosystem("chase","pool","No direct partner transfer. Combine eligible points into a transfer-enabled Sapphire/Ink account first; that card’s rate applies.");
  if(name==="Ink Business Premier")return {kind:"none",label:"No travel transfers",partners:[],note:"Ink Premier points cannot be moved to other Chase cards or travel partners.",source:"https://creditcards.chase.com/ink-business-credit-cards/customers/reward"};
 }
 if(issuer==="American Express" && ["Green","Gold","Platinum","Platinum (Schwab)","Platinum (Morgan Stanley)","Business Green","Business Gold","Business Platinum","Blue Business Plus"].includes(name))return ecosystem("amex","direct","Direct Membership Rewards transfer; confirm account rate.");
 if(issuer==="Capital One" && /^(Venture|VentureOne|Venture X|Venture Business|VentureOne Business|Venture X Business|Spark Miles|Spark Miles Select)$/.test(name))return ecosystem("capital","direct","Direct miles transfer.");
 if(issuer==="Capital One" && ["Quicksilver","Savor","Spark 1.5% Cash Select"].includes(name))return ecosystem("capital","pool","No direct transfer. Eligible accounts may move cash rewards to a Capital One miles card first; confirm the option in your account.");
 if(issuer==="Citi"){
  if(["Strata Elite","Strata Premier","Prestige"].includes(name))return ecosystem("citi","direct","Direct transfer; card-specific rates apply.");
  if(["Strata","Double Cash","Custom Cash"].includes(name))return ecosystem("citi","direct","Direct transfer under current public terms, with potentially reduced ratios; verify the signed-in rate.");
  if(name==="AT&T Points Plus")return ecosystem("citi","direct","Card-dependent rates; AAdvantage excluded for this card alone.",["American AAdvantage"]);
 }
 if(issuer==="Wells Fargo" && ["Autograph","Autograph Journey"].includes(name))return ecosystem("wells","direct","Direct points transfer.");
 if(issuer==="Wells Fargo" && /^Bilt (Blue|Obsidian|Palladium)$/.test(name))return ecosystem("bilt","direct","Earned Bilt Points are transferable through Bilt Rewards. The community feed’s issuer label may be outdated.");
 // Co-brands are tagged by their own program, never by the issuing bank’s ecosystem.
 if(issuer==="American Express"){
  if(name.startsWith("Delta SkyMiles"))return loyalty(a("Delta SkyMiles",sky));
  if(name.startsWith("Hilton Honors"))return loyalty(h("Hilton Honors"));
  if(name.startsWith("Marriott Bonvoy"))return loyalty(h("Marriott Bonvoy"));
 }
 if(issuer==="Chase"){
  if(name.startsWith("Marriott Bonvoy"))return loyalty(h("Marriott Bonvoy"));
  if(name.startsWith("United "))return loyalty(a("United MileagePlus",star));
  if(name.startsWith("Southwest "))return loyalty(a("Southwest Rapid Rewards"));
  if(name.startsWith("IHG "))return loyalty(h("IHG One Rewards"));
  if(name.startsWith("World of Hyatt"))return loyalty(h("World of Hyatt"));
  if(name==="Aeroplan")return loyalty(a("Air Canada Aeroplan",star));
  if(name.startsWith("British Airways"))return loyalty(a("British Airways Club",one));
  if(name.startsWith("Iberia"))return loyalty(a("Iberia Club",one));
  if(name.startsWith("Aer Lingus"))return loyalty(a("Aer Lingus AerClub"));
 }
 if(issuer==="Bank of America"){
  if(name.startsWith("Atmos Rewards"))return loyalty(a("Atmos Rewards (Alaska/Hawaiian)",one));
  if(name==="Air France KLM")return loyalty(a("Flying Blue",sky));
 }
 if(issuer==="Citi" && name.startsWith("AAdvantage"))return loyalty(a("American AAdvantage",one));
 if(issuer==="Barclays"){
  if(name.startsWith("Emirates Skywards"))return loyalty(a("Emirates Skywards"));
  if(name.startsWith("Frontier Airlines"))return loyalty(a("Frontier Miles"));
  if(name.startsWith("Hawaiian Airlines"))return loyalty(a("Atmos Rewards (Alaska/Hawaiian)",one));
  if(name.startsWith("JetBlue"))return loyalty(a("JetBlue TrueBlue"));
  if(name.startsWith("Lufthansa"))return loyalty(a("Lufthansa Miles & More",star));
  if(name.startsWith("Wyndham Rewards"))return loyalty(h("Wyndham Rewards"));
  if(name==="Breeze")return loyalty(a("BreezePoints"));
 }
 if(issuer==="First Electronic Bank"){
  if(name.startsWith("LATAM Airlines"))return loyalty(a("LATAM Pass"));
  if(name.startsWith("Cardless Qatar"))return loyalty(a("Qatar Airways Privilege Club",one));
  if(name.startsWith("Avianca LifeMiles"))return loyalty(a("Avianca LifeMiles",star));
 }
 if(issuer==="FNBO"){
  if(name.startsWith("ANA Card"))return loyalty(a("ANA Mileage Club",star));
  if(name.startsWith("Amtrak Guest Rewards"))return loyalty(o("Amtrak Guest Rewards"));
  if(name.startsWith("Best Western Rewards"))return loyalty(h("Best Western Rewards"));
 }
 if(issuer==="Synchrony"){
  if(name==="Cathay Pacific")return loyalty(a("Cathay Pacific Asia Miles",one));
  if(name==="Virgin Red Rewards")return loyalty(o("Virgin Red"));
 }
 if(issuer==="U.S. Bank" && /^Skypass/.test(name))return loyalty(a("Korean Air SKYPASS",sky));
 if(issuer==="Wells Fargo"){
  if(name.startsWith("Choice Privileges"))return loyalty(h("Choice Privileges"));
  if(name.startsWith("Expedia One Key"))return loyalty(o("One Key"));
 }
 return {kind:"none",label:"No verified direct travel transfer",partners:[],note:"No flexible airline/hotel transfer eligibility confirmed for this product. Check issuer terms for any account-specific combination options."};
}
export function cardTransferTags(c:CardTransfer):string[]{
 const alliances=Array.from(new Set(c.partners.flatMap(p=>p.alliance?[p.alliance]:[])));
 const hotelNames=c.partners.filter(p=>p.type==="hotel").map(p=>p.name);
 return c.kind==="loyalty"?alliances:[...alliances,...hotelNames];
}
export function cardTransferSearchText(c:CardTransfer):string{
 return [c.label,c.kind,...cardTagOptions(c).map(t=>t.label)].join(" ").toLowerCase();
}

export const TRANSFER_STATUS_LABELS = {
 direct: "Direct transfers",
 pool: "Combine first",
 loyalty: "Co-branded rewards",
 none: "No verified direct transfer",
} as const;

export type CardTagGroup = "Card issuers" | "Transfer eligibility" | "Airline alliances" | "Hotel & other programs" | "Airline programs" | "Rewards ecosystems";
export type CardTagOption = { id: string; label: string; group: CardTagGroup };

/** Include the displayed badges as well as the individual programs shown in the expanded card. */
export function cardTagOptions(transfer: CardTransfer): CardTagOption[] {
 const tags: CardTagOption[] = [{id: `status:${transfer.kind}`, label: TRANSFER_STATUS_LABELS[transfer.kind], group:"Transfer eligibility"}];
 if (transfer.kind === "none") return tags;
 if (transfer.kind !== "loyalty") tags.push({id:`ecosystem:${transfer.label}`, label:transfer.label, group:"Rewards ecosystems"});
 for (const name of new Set(transfer.partners.flatMap(p => p.alliance ? [p.alliance] : []))) {
  tags.push({id:`alliance:${name}`, label:name, group:"Airline alliances"});
 }
 for (const p of transfer.partners) {
  tags.push({id:`partner:${p.name}`, label:p.name, group:p.type==="airline"?"Airline programs":"Hotel & other programs"});
 }
 return tags;
}

export function issuerTag(issuer: string): CardTagOption {
 const label=canonicalIssuer(issuer);
 return {id:`issuer:${label.toLowerCase()}`,label:label==="Bank of America"?"Bank of America (BoA)":label,group:"Card issuers"};
}

export const CARD_TAG_GROUPS: CardTagGroup[] = ["Card issuers", "Transfer eligibility", "Airline alliances", "Hotel & other programs", "Rewards ecosystems", "Airline programs"];

export function availableCardTags(cards: CardIdentity[]): CardTagOption[] {
 const unique = new Map<string, CardTagOption>();
 for (const c of cards) for (const tag of [issuerTag(canonicalIssuer(c.issuer,c.name)), ...cardTagOptions(cardTransfer(c))]) unique.set(tag.id, tag);
 return [...unique.values()].sort((a,b) => CARD_TAG_GROUPS.indexOf(a.group)-CARD_TAG_GROUPS.indexOf(b.group) || a.label.localeCompare(b.label));
}

/** Issuers and eligibility types are alternatives within each group; all partner tags must match. */
export function matchesCardTags(transfer: CardTransfer, selected: readonly string[], issuer?: string): boolean {
 const ids = new Set(cardTagOptions(transfer).map(t=>t.id));
 if (issuer) ids.add(issuerTag(issuer).id);
 const statuses=selected.filter(id=>id.startsWith("status:"));
 const issuers=selected.filter(id=>id.startsWith("issuer:"));
 return (!issuers.length || issuers.some(id=>ids.has(id))) && (!statuses.length || statuses.some(id=>ids.has(id))) && selected.filter(id=>!id.startsWith("status:") && !id.startsWith("issuer:")).every(id=>ids.has(id));
}
