import { computeBudget, rentSource, type CityData } from './lifestyle-data';
import { HUD_RENTS } from './hud-rents';
import type { Costs } from './budget-plan';
export type CategoryKey = 'rent'|'food'|'transport'|'healthcare'|'utilities'|'insurance'|'personal'|'discretionary';
export interface DetailItem { label: string; price?:string; note?:string; href?:string }
export interface CategoryDetail { description:string; items:DetailItem[] }
const BLS='https://www.bls.gov/regions/midwest/data/consumerexpenditures_selectedareas_table.htm';
const KFF='https://www.kff.org/health-costs/2026-employer-health-benefits-survey/';
const HUD='https://www.huduser.gov/portal/datasets/fmr/fmr2026/FY2026_FMR_Schedule.pdf';
const BEA='https://www.bea.gov/data/prices-inflation/regional-price-parities-state-and-metro-area';
const usd=(n:number)=>'$'+Math.round(n).toLocaleString('en-US');
const monthly=(annual:number)=>usd(annual/12)+'/mo';
type Bench=[name:string,food:number,health:number];
// BLS 2023–24 metro consumer-unit averages (annual, all household sizes). Not the app's calculator inputs.
const METRO:Record<string,Bench>={nyc:['New York metro',7033,6045],philly:['Philadelphia metro',7044,6535],boston:['Boston metro',7993,7464],chicago:['Chicago metro',7148,7114],detroit:['Detroit metro',5815,5542],minneapolis:['Minneapolis–St. Paul metro',6273,7654],'st-louis-mo':['St. Louis metro',6312,6442],dc:['Washington DC metro',7005,8275],baltimore:['Baltimore metro',8305,6048],atlanta:['Atlanta metro',6074,6255],miami:['Miami metro',5331,4467],dallas:['Dallas–Fort Worth metro',5353,6536],'fort-worth-tx':['Dallas–Fort Worth metro',5353,6536],houston:['Houston metro',6055,5692],tampa:['Tampa metro',5127,5756],la:['Los Angeles metro',6546,5906],sf:['San Francisco metro',7534,6914],'san-diego':['San Diego metro',7618,7435],seattle:['Seattle metro',7607,6750],phoenix:['Phoenix metro',5626,7064],denver:['Denver metro',6990,7608],'honolulu-hi':['Honolulu metro',8502,5879],'anchorage-ak':['Anchorage metro',8007,7441]};
const REGION:Record<string,{states:string;bench:Bench}>={Northeast:{states:'CT ME MA NH NJ NY PA RI VT',bench:['Northeast region',7453,6533]},Midwest:{states:'IL IN IA KS MI MN MO NE ND OH SD WI',bench:['Midwest region',7017,6917]},South:{states:'AL AR DE DC FL GA KY LA MD MS NC OK SC TN TX VA WV',bench:['South region',5280,6066]},West:{states:'AK AZ CA CO HI ID MT NV NM OR UT WA WY',bench:['West region',7450,6713]}};
export function expenditureBenchmark(city:CityData){
 if(city.country!=='US')return null;
 const metro=METRO[city.id];
 const row=metro??Object.values(REGION).find(r=>r.states.split(' ').includes(city.stateCode))?.bench??['United States',6491,6470];
 return {area:row[0],food:row[1],health:row[2],period:metro?'2023–24':'2025'};
}
const GROCERIES:Record<string,[string,string]>={
 'madison-wi':['Pick ’n Save','https://www.picknsave.com/stores/grocery/wi/madison'],
 'milwaukee-wi':['Pick ’n Save','https://www.picknsave.com/stores/grocery/wi/milwaukee'],
 chicago:['Jewel-Osco','https://local.jewelosco.com/il/chicago.html'],dallas:['Kroger','https://www.kroger.com/stores/grocery/tx/dallas'],
 nyc:['Trader Joe’s','https://locations.traderjoes.com/ny/new-york/'],boston:['Trader Joe’s','https://locations.traderjoes.com/ma/boston/'],
 la:['Ralphs','https://www.ralphs.com/stores/grocery/ca/los-angeles'],sf:['Safeway','https://local.safeway.com/safeway/ca/san-francisco.html'],
 seattle:['Safeway','https://local.safeway.com/safeway/wa/seattle.html'],tokyo:['Seiyu','https://www.seiyu.co.jp/searchshop/tokyo/'],
 seoul:['Emart (Sinchon)','https://store.emart.com/branch/view.do?id=1139']};
const HOUSING_AREAS:Record<string,[string,string,string]>={
 'madison-wi':['Madison HUD area, Dane County','Downtown / Isthmus, Near West (UW area), Near East; areas to compare, not a claim that most newcomers choose them.','https://www.cityofmadison.com/dpced/planning/plans-projects/area-plans'],
 'milwaukee-wi':['Milwaukee–Waukesha metro (Milwaukee, Ozaukee, Washington, Waukesha counties)','',''],
 chicago:['Chicago–Joliet–Naperville HUD area (Cook, DuPage, Kane, Lake, McHenry, Will counties)','Lakeview, Logan Square, South Loop; compare commute and listings.','https://www.choosechicago.com/neighborhoods/'],
 dallas:['Dallas HUD area (Collin, Dallas, Denton, Ellis, Hunt, Kaufman, Rockwall counties)','Uptown, Oak Lawn, Lower Greenville; compare commute and listings.','https://www.visitdallas.com/neighborhoods/'],
 'fort-worth-tx':['Fort Worth–Arlington HUD area (Johnson, Parker, Tarrant counties)','',''],
 'el-paso-tx':['El Paso HUD area, El Paso County','','']};
const TRANSIT:Record<string,[string,string]>={'madison-wi':['Madison Metro Transit','https://www.cityofmadison.com/metro/fares'],chicago:['CTA','https://www.transitchicago.com/fares/'],dallas:['DART','https://www.dart.org/fare'],tokyo:['Tokyo Metro','https://www.tokyometro.jp/en/ticket/regular/index.html']};
type Plan=Costs&{grossIncome:number;monthlyNet:number;discretionary:number;afterEssentials:number;savingsCapacity:number;shortfall:number;rentBedrooms:string};
export function getCategoryDetail(key:CategoryKey, city:CityData, plan:Plan, household:number):CategoryDetail {
 const base=computeBudget(city,plan.grossIncome,household);
 const costKey=key==='transport'?'transportation':key;
 const amount=plan[costKey], defaultAmount=base[costKey];
 const description=`Your plan: ${usd(amount)}/mo. ${amount!==defaultAmount?'This differs from the calculator default.':'This is the calculator default.'} Published reference figures below provide context, not live quotes or exact inputs.`;
 const rpp=city.rpp/100, factor=1+(household-1)*0.4;
 const model=(baseline:number,householdAdjusted=false):DetailItem=>({label:'Default calculation',price:usd(defaultAmount)+'/mo',note:`${usd(baseline)} base × ${rpp.toFixed(2)} modeled location factor${householdAdjusted?` × ${factor.toFixed(2)} household factor`:''}. These are planning assumptions, not surveyed local prices.`,href:city.country==='US'?BEA:undefined});
 const avg=expenditureBenchmark(city);
 const items:DetailItem[]=[];
 switch(key){
 case 'rent':{
  const area=HOUSING_AREAS[city.id];const index=['Studio','1 BR','2 BR','3 BR','4 BR'].indexOf(base.rentBedrooms);
  const fmr=HUD_RENTS[city.id]?.[index];
  if(fmr!=null){items.push({label:`FY2026 gross FMR (${base.rentBedrooms})`,price:usd(fmr)+'/mo',note:`${area?.[0]??city.name+' area'}; HUD estimates the 40th percentile of rental costs for recent movers, not a specific neighborhood or luxury apartment.`,href:HUD},{label:'Default rent calculation',price:usd(base.rent)+'/mo',note:`${usd(fmr)} gross benchmark − ${usd(base.utilities)} modeled utilities, counted separately.`});}
  else items.push({label:'Default rent calculation',price:usd(base.rent)+'/mo',note:`${base.rentBedrooms}. ${rentSource(city)} No verified neighborhood-level rent used.`});
  if(area?.[1])items.push({label:'Neighborhoods to research',note:area[1],href:area[2]});
  else items.push({label:'Neighborhood context',note:'No neighborhood-specific lease or newcomer distribution data confirmed. Compare listings near work or transit and enter actual rent.'});
  items.push({label:'Move-in costs',note:'Security deposit, fees and furnishings are not included in recurring rent.'});break;}
 case 'food':{
  items.push(model(350,true),{label:'Weekly household allowance',price:usd(amount*12/52)+'/week',note:'Groceries and basic food spending; allocate dining out separately if desired.'});
  const grocery=GROCERIES[city.id];if(grocery)items.push({label:'Local grocery example',note:`${grocery[0]} — verified local chain/location, not a priced basket. Compare produce, rice, bread, eggs, milk and protein.`,href:grocery[1]});
  else items.push({label:'Grocery example',note:'Use a grocery store near your planned address; no chain or basket verified for this city.',href:city.country==='US'?'https://locations.traderjoes.com/':undefined});
  if(avg)items.push({label:`BLS ${avg.area} food at home (${avg.period})`,price:monthly(avg.food),note:'Average consumer unit across all household sizes; groceries only, not a one-person budget.',href:BLS});break;}
 case 'healthcare':{
  items.push(model(250,true),{label:'What to budget',note:'Premiums you personally pay, copays, prescriptions, dental and vision; avoid counting payroll deductions twice.'});
  if(avg)items.push({label:`BLS ${avg.area} healthcare (${avg.period})`,price:monthly(avg.health),note:'Average consumer-unit healthcare spending including premiums; not a single-person estimate.',href:BLS},{label:'KFF 2026 employer coverage: worker premium contribution',price:'$139/mo single · $623/mo family',note:'National average based on $1,672 and $7,471 per year; excludes deductibles, copays and other out-of-pocket costs.',href:KFF},{label:'Average single deductible where applicable',price:'$1,955/year',note:'KFF 2026, among covered workers whose plans have a general annual deductible.',href:KFF});
  else if(city.country==='JP')items.push({label:'Japan public health coverage',price:'Typically 30% patient share',note:'For eligible insured residents, exceptions depend on age and income. Premiums are separate; not a monthly cost quote.',href:'https://www.hokeniryo.metro.tokyo.lg.jp/iryo/iryo_hoken/medical_info_eng/insurance'});
  else if(city.country==='KR')items.push({label:'Korea NHIS outpatient clinic',price:'Typically 30% of covered charges',note:'Patient share varies by type of facility and service; premiums are separate.',href:'https://www.nhis.or.kr/english/wbheaa02600m01.do'});
  else items.push({label:'Country-specific coverage',note:'No verified local premium or copay data. Check eligibility and actual insurance costs.'});break;}
 case 'transport':{items.push(model(400),{label:'Underlying scenario',note:'Mixed travel allowance for one household; not a transit pass, car loan or mileage quote. If driving, use actual fuel, parking and maintenance; avoid counting insurance twice.'});const t=TRANSIT[city.id];if(t)items.push({label:'Local transit operator',note:`${t[0]} — current fares and passes`,href:t[1]});break;}
 case 'utilities':items.push(model(120),{label:'Electricity, heat, water',note:'Modeled base apartment utilities; check what is included in rent and add internet/phone if needed. HUD rent uses the modeled utility deduction, not a quoted bill.'});if(city.country==='US')items.push({label:'US 2025 BLS utilities, fuels and public services',price:monthly(4931),note:'All consumer units, broader than the calculator allowance.',href:BLS});break;
 case 'insurance':items.push({label:'Default calculation',price:usd(defaultAmount)+'/mo',note:`$100 base × ${factor.toFixed(2)} household factor; no location adjustment. This is a reserve, not an insurance quote.`},{label:'What to include',note:'Renters, car, and other non-health policies, only where relevant; actual premiums depend on coverage and personal circumstances.'});break;
 case 'personal':items.push(model(80,true),{label:'What to include',note:'Toiletries, haircuts, clothing and routine personal purchases. Not a live item-by-item price list.'});if(city.country==='US')items.push({label:'US 2025 BLS apparel and services',price:monthly(2010),note:'All consumer units; clothing only, not all personal expenses.',href:BLS});break;
 case 'discretionary':items.push({label:'Default calculation',price:usd(defaultAmount)+'/mo',note:`Half of the default positive balance after essentials, rounded down. The rest is reserved for savings.`},{label:'Your current balance',price:usd(plan.afterEssentials)+'/mo',note:`Allocated discretionary: ${usd(plan.discretionary)}; savings: ${usd(plan.savingsCapacity)}; shortfall: ${usd(plan.shortfall)}.`},{label:'What to include',note:'Dining out, entertainment, travel and optional subscriptions; not money required for essentials.'});break;
 }
 return {description,items};
}
