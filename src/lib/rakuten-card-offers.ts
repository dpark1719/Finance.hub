export const RAKUTEN_CARD_SOURCE="https://www.rakuten.com/mktg/banking";
export const RAKUTEN_CARD_CHECKED="2026-12-22T04:00:00Z";
type PortalCard={slug:string;name:string;amount:number;upTo?:boolean};
export const RAKUTEN_CARD_SNAPSHOT:PortalCard[]=[
 {slug:"citistrataelitecard",name:"Citi Strata Elite",amount:325},
 {slug:"bofatravelrewardscreditcard",name:"Bank of America Travel Rewards",amount:305},
 {slug:"bankofamericapremiumrewardscreditcard",name:"Bank of America Premium Rewards",amount:285},
 {slug:"citistratacard",name:"Citi Strata",amount:255},
 {slug:"citistratapremiercard",name:"Citi Strata Premier",amount:255},
 {slug:"citidoublecashcard",name:"Citi Double Cash",amount:255},
 {slug:"chasefreedomunlimited",name:"Chase Freedom Unlimited",amount:100,upTo:true},
 {slug:"bofacustomizedcashrewardscreditcard",name:"Bank of America Customized Cash Rewards",amount:50},
 {slug:"bofaunlimitedcashrewardscreditcard",name:"Bank of America Unlimited Cash Rewards",amount:25},
];
export type RakutenOffer=PortalCard & {url:string};
const url=(slug:string)=>"https://www.rakuten.com/shop/"+slug;
export function rakutenSnapshot():RakutenOffer[]{return RAKUTEN_CARD_SNAPSHOT.map(c=>({...c,url:url(c.slug)}));}
/** Parse only known card-specific offers on the public finance listing. Do not trust
 * free-form text in other listings, or infer a value from an old "was" price. */
export function parseRakutenCardOffers(html:string):RakutenOffer[]{
 const known=new Map(RAKUTEN_CARD_SNAPSHOT.map(c=>[c.slug,c]));
 const found=new Map<string,Map<string,RakutenOffer>>();
 const anchors=/<a\b[^>]*\bhref="https:\/\/www\.rakuten\.com\/shop\/([a-z0-9]+)"[^>]*>([\s\S]*?)<\/a>/gi;
 for(const m of html.matchAll(anchors)){
  const slug=m[1].toLowerCase(),c=known.get(slug);if(!c)continue;
  const contents=m[2].replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/\s+/g," ");
  const match=/(Up to\s+)?\$([\d,]+(?:\.\d{1,2})?)\s+Cash Back/i.exec(contents);
  if(!match)continue;
  const amount=Number(match[2].replace(/,/g,"")),upTo=Boolean(match[1]);
  if(!Number.isFinite(amount)||amount<=0||amount>10000)continue;
  const options=found.get(slug)??new Map<string,RakutenOffer>();options.set(amount+":"+upTo,{slug,name:c.name,amount,upTo,url:url(slug)});found.set(slug,options);
 }
 return [...found.values()].flatMap(x=>x.size===1?[...x.values()]:[]).sort((a,b)=>b.amount-a.amount);
}

const CARD_MATCH:Record<string,[string,string]>={
 citistrataelitecard:["Citi","Strata Elite"],
 citistratacard:["Citi","Strata"],
 citistratapremiercard:["Citi","Strata Premier"],
 citidoublecashcard:["Citi","Double Cash"],
 bofatravelrewardscreditcard:["Bank of America","Travel Rewards"],
 bankofamericapremiumrewardscreditcard:["Bank of America","Premium Rewards"],
 bofacustomizedcashrewardscreditcard:["Bank of America","Customized Cash Rewards"],
 bofaunlimitedcashrewardscreditcard:["Bank of America","Unlimited Cash Rewards"],
 chasefreedomunlimited:["Chase","Freedom Unlimited"],
};
export function rakutenOfferForCard(offers:readonly RakutenOffer[],card:{issuer:string;name:string;isBusinessCard:boolean}){
 if(card.isBusinessCard)return null;
 return offers.find(o=>CARD_MATCH[o.slug]?.[0]===card.issuer&&CARD_MATCH[o.slug]?.[1]===card.name)??null;
}
