/** Equal all-in debit, net amount received. A reference comparison is not a provider fee disclosure. */
export function evaluateFxQuote(totalPaid:number,received:number,referenceRate?:number|null){
 if(!Number.isFinite(totalPaid)||totalPaid<=0||!Number.isFinite(received)||received<=0)return null;
 const effectiveRate=received/totalPaid;
 if(referenceRate==null||!Number.isFinite(referenceRate)||referenceRate<=0)return {effectiveRate,difference:null,costPct:null};
 const baseline=totalPaid*referenceRate;
 return {effectiveRate,difference:baseline-received,costPct:(1-received/baseline)*100};
}
