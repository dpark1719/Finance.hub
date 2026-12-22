export const WISE_CURRENCIES=["USD","JPY","KRW"] as const;
export type WiseCurrency=(typeof WISE_CURRENCIES)[number];
export const WISE_DOCS="https://docs.wise.com/guides/product/send-money/quotes";
export const WISE_PRICING="https://wise.com/us/pricing/send-money";
export type WiseMethod={method:"BANK_TRANSFER"|"DEBIT"|"CREDIT"|"BALANCE";fee:number;received:number;available:boolean};
export type WiseQuote={from:WiseCurrency;to:WiseCurrency;amount:number;rate:number;checkedAt:string;expiresAt:string;methods:WiseMethod[]};
export function wiseCurrency(v:unknown):v is WiseCurrency{return typeof v==="string"&&WISE_CURRENCIES.includes(v as WiseCurrency)}
export function validWiseAmount(currency:WiseCurrency,amount:number){
 return Number.isFinite(amount)&&amount>0&&amount<=100_000_000&&Math.abs(amount*(currency==="USD"?100:1)-Math.round(amount*(currency==="USD"?100:1)))<1e-6;
}
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
type RawMethod={payIn?:string;payOut?:string;disabled?:boolean;allowedProfileTypes?:string[];sourceCurrency?:string;targetCurrency?:string;sourceAmount?:number;targetAmount?:number;price?:{total?:{value?:{currency?:string;amount?:number}}}};
type RawQuote={sourceCurrency?:string;targetCurrency?:string;sourceAmount?:number;rate?:number;createdTime?:string;expirationTime?:string;rateExpirationTime?:string;paymentOptions?:RawMethod[]};
export function normalizeWiseQuote(raw:unknown,from:WiseCurrency,to:WiseCurrency,amount:number,now=Date.now()):WiseQuote|null{
 if(!raw||typeof raw!=="object")return null;
 const q=raw as RawQuote;
 if(q.sourceCurrency!==from||q.targetCurrency!==to||q.sourceAmount!==amount||!finite(q.rate)||q.rate<=0||!Array.isArray(q.paymentOptions))return null;
 const checked=Date.parse(q.createdTime??"");
 const expiry=Math.min(Date.parse(q.expirationTime??""),Date.parse(q.rateExpirationTime??""),checked+120000);
 if(!Number.isFinite(checked)||checked>now+60000||!Number.isFinite(expiry)||expiry<=now)return null;
 const methods:WiseMethod[]=[];
 for(const method of ["BANK_TRANSFER","DEBIT","CREDIT","BALANCE"] as const){
  const p=q.paymentOptions.find(x=>x.payIn===method&&x.payOut==="BANK_TRANSFER"&&x.sourceCurrency===from&&x.targetCurrency===to&&x.sourceAmount===amount&&(!x.allowedProfileTypes||x.allowedProfileTypes.includes("PERSONAL")));
  if(!p||typeof p.disabled!=="boolean")continue;
  const price=p.price?.total?.value;
  if(price?.currency!==from||!finite(price.amount)||price.amount<0||price.amount>=amount||!finite(p.targetAmount)||p.targetAmount<=0)continue;
  // Do not infer fees from the ECB rate or fabricate a net receipt.
  methods.push({method,fee:price.amount,received:p.targetAmount,available:!p.disabled});
 }
 if(!methods.length)return null;
 return {from,to,amount,rate:q.rate,checkedAt:new Date(checked).toISOString(),expiresAt:new Date(expiry).toISOString(),methods};
}
