/** Dated area rent comparisons, not live listings. Local ratios avoid mixing exchange rates. */
const TOKYO_SOURCE = "https://www.homes.co.jp/chintai/tokyo/";
const SEOUL_SOURCE = "https://www.yna.co.kr/view/AKR20261126044000003";
const SEOUL_SEPT = "https://en.sedaily.com/realestate/2026/10/22/seoul-studio-rents-top-710000-won-a-month";
type Ward = {name:string; aliases:string[]; rent:number[]};
const tokyo: Ward[] = [
 {name:"Shinjuku",aliases:["Shinjuku-ku","新宿区"],rent:[138400,229500,329400,390100]},
 {name:"Shibuya",aliases:["Shibuya-ku","渋谷区"],rent:[149400,261600,388900,487800]},
 {name:"Meguro",aliases:["Meguro-ku","目黒区","Nakameguro","Naka-meguro","中目黒"],rent:[139100,244700,348800,443600]},
 {name:"Minato",aliases:["Minato-ku","港区","Roppongi","Aoyama","Azabu"],rent:[159400,306500,496600,573400]},
 {name:"Chiyoda",aliases:["Chiyoda-ku","千代田区"],rent:[154100,245900,376500,589900]},
 {name:"Chuo",aliases:["Chuo-ku","中央区","Ginza"],rent:[149800,236100,340400,444400]},
 {name:"Bunkyo",aliases:["Bunkyo-ku","文京区"],rent:[135600,209300,271500,395900]},
 {name:"Taito",aliases:["Taito-ku","台東区","Asakusa","Ueno"],rent:[135700,193200,252800,336200]},
 {name:"Sumida",aliases:["Sumida-ku","墨田区"],rent:[122500,184900,247900,303500]},
 {name:"Koto",aliases:["Koto-ku","江東区"],rent:[128900,182300,267800,325500]},
 {name:"Shinagawa",aliases:["Shinagawa-ku","品川区"],rent:[125000,206700,298800,389200]},
 {name:"Ota",aliases:["Ota-ku","大田区"],rent:[111400,168400,230900,283100]},
 {name:"Setagaya",aliases:["Setagaya-ku","世田谷区","Shimokitazawa"],rent:[120900,198700,271800,332400]},
 {name:"Nakano",aliases:["Nakano-ku","中野区"],rent:[110000,182600,244100,328000]},
 {name:"Suginami",aliases:["Suginami-ku","杉並区"],rent:[107700,168900,239200,302900]},
 {name:"Toshima",aliases:["Toshima-ku","豊島区","Ikebukuro"],rent:[121600,186300,263900,358600]},
 {name:"Kita",aliases:["Kita-ku","北区"],rent:[110500,166500,234400,295100]},
 {name:"Arakawa",aliases:["Arakawa-ku","荒川区"],rent:[107400,170800,227800,261100]},
 {name:"Itabashi",aliases:["Itabashi-ku","板橋区"],rent:[99700,146800,210600,247100]},
 {name:"Nerima",aliases:["Nerima-ku","練馬区"],rent:[96400,158900,223500,261700]},
 {name:"Adachi",aliases:["Adachi-ku","足立区"],rent:[89400,136300,174900,222600]},
 {name:"Katsushika",aliases:["Katsushika-ku","葛飾区"],rent:[88900,137300,184100,221500]},
 {name:"Edogawa",aliases:["Edogawa-ku","江戸川区"],rent:[94800,171500,221100,237200]},
];
const seoul = [
 {name:"Gangnam",aliases:["Gangnam-gu","강남구"],market:970000,baseline:700000,date:"October 2026",source:SEOUL_SOURCE},
 {name:"Mapo",aliases:["Mapo-gu","Hongdae","홍대","마포구"],market:1.08,baseline:1,date:"September 2026",source:SEOUL_SEPT},
 {name:"Yongsan",aliases:["Yongsan-gu","용산구","Itaewon"],market:930000,baseline:700000,date:"October 2026",source:SEOUL_SOURCE},
 {name:"Geumcheon",aliases:["Geumcheon-gu","금천구"],market:830000,baseline:700000,date:"October 2026",source:SEOUL_SOURCE},
 {name:"Yeongdeungpo",aliases:["Yeongdeungpo-gu","영등포구"],market:790000,baseline:700000,date:"October 2026",source:SEOUL_SOURCE},
 {name:"Gwangjin",aliases:["Gwangjin-gu","광진구"],market:760000,baseline:700000,date:"October 2026",source:SEOUL_SOURCE},
];
export function normalizeArea(value:string){return value.normalize("NFKD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");}
function matches(name:string,aliases:string[],input:string){const q=normalizeArea(input);return !!q&&[name,...aliases].some(x=>normalizeArea(x)===q);}
export function internationalAreaNames(cityId:string,household=1){
 if(cityId==="tokyo")return tokyo.flatMap(x=>[x.name,...x.aliases.filter(a=>/^[A-Za-z]/.test(a)&&!a.endsWith("-ku"))]);
 if(cityId==="seoul"&&household<=2)return seoul.flatMap(x=>[x.name,...x.aliases.filter(a=>/^[A-Za-z]/.test(a)&&!a.endsWith("-gu"))]);
 return [];
}
export type InternationalBenchmark = {area:string;ratio:number;date:string;source:string;description:string;reference:string};
export function internationalNeighborhoodBenchmark(cityId:string,name:string,household:number):InternationalBenchmark|null{
 if(cityId==="tokyo"){
  const ward=tokyo.find(x=>matches(x.name,x.aliases,name)); if(!ward)return null;
  const i=household<=2?1:household<=4?2:3;
  const values=tokyo.map(x=>x.rent[i]).sort((a,b)=>a-b);
  const baseline=values[Math.floor(values.length/2)];
  const group=["studio/1K/1DK","1LDK/2K/2DK","2LDK/3K/3DK","3LDK/4K/4DK"][i];
  return {area:ward.name+" ward",ratio:ward.rent[i]/baseline,date:"Checked Dec 21, 2026",source:TOKYO_SOURCE,description:"LIFULL HOME'S listing-based rent, "+group+", near stations. Median of the 23 ward benchmarks (not a citywide weighted average).",reference:`¥${ward.rent[i].toLocaleString("en-US")} vs ¥${baseline.toLocaleString("en-US")}/month`};
 }
 if(cityId==="seoul"&&household<=2){
  const district=seoul.find(x=>matches(x.name,x.aliases,name));if(!district)return null;
  return {area:district.name+"-gu",ratio:district.market/district.baseline,date:district.date,source:district.source,description:"Dabang analysis of small studio leases (≤33 m²) at a ₩10m deposit. District-to-city rent ratio is a proxy for a small household; deposits are excluded.",reference:district.baseline===1?"108% of Seoul studio rent":`₩${district.market.toLocaleString("en-US")} vs ₩${district.baseline.toLocaleString("en-US")}/month`};
 }
 return null;
}
