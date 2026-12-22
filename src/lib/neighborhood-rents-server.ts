import dataset from "./neighborhood-rents.generated.json";
import type { CityData } from "./lifestyle-types";
import type { NeighborhoodRentSnapshot } from "./neighborhood-rents";
type CityRow={cityRent:number|null;zips:Record<string,number>};
const data=dataset as {date:string;cities:Record<string,CityRow>};
const MAD="https://www.cityofmadison.com/fire/contact";
const areaExamples:Record<string,Record<string,{label:string;areaSource:string}>>={
  "madison-wi":{
    "53703":{label:"Downtown / Willy Street (example ZIP)",areaSource:MAD},
    "53711":{label:"Monroe Street / near west (example ZIP)",areaSource:MAD},
    "53705":{label:"Hilldale / near west (example ZIP)",areaSource:MAD},
    "53719":{label:"West Towne (example ZIP)",areaSource:MAD},
    "53713":{label:"South side (example ZIP)",areaSource:MAD},
    "53714":{label:"East Towne (example ZIP)",areaSource:MAD},
    "53704":{label:"North side (example ZIP)",areaSource:MAD},
    "53718":{label:"Far east side (example ZIP)",areaSource:MAD},
  },
  chicago:{
    "60657":{label:"Lakeview East (example ZIP)",areaSource:"https://www.choosechicago.com/listing/lakeview-east/"},
    "60647":{label:"Logan Square (example ZIP)",areaSource:"https://www.choosechicago.com/listing/logan-boulevard/"},
    "60605":{label:"South Loop (example ZIP)",areaSource:"https://www.choosechicago.com/listing/chicagos-lakefront-trail/"},
  },
  dallas:{"75206":{label:"Lower Greenville (example ZIP)",areaSource:"https://www.visitdallas.com/blog/best-nightlife-in-dallas-bars-live-music-and-late-night-eats/"}},
};
export function getNeighborhoodRents(city:Pick<CityData,"id"|"name"|"stateCode"|"country">):NeighborhoodRentSnapshot {
  // Zillow uses New York rather than New York City in both city and ZIP files.
  const cityName=city.id==="nyc"&&city.stateCode==="NY"?"new york":city.name.toLowerCase();
  const row=city.country==="US"?data.cities[city.stateCode.toUpperCase()+"|"+cityName]:undefined;
  return {cityId:city.id,date:data.date,cityRent:row?.cityRent??null,options:Object.entries(row?.zips??{}).map(([zip,marketRent])=>({zip,marketRent,...areaExamples[city.id]?.[zip]})).sort((a,b)=>Number(Boolean(b.label))-Number(Boolean(a.label))||a.zip.localeCompare(b.zip))};
}
