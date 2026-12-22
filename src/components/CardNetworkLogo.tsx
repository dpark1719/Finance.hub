import Image from "next/image";
const logos:Record<string,{src:string;width:number;height:number}>={
 Visa:{src:"/networks/visa.svg",width:58,height:19},
 Mastercard:{src:"/networks/mastercard.svg",width:46,height:29},
 "American Express":{src:"/networks/amex.svg",width:32,height:32},
 Discover:{src:"/networks/discover.svg",width:72,height:14},
};
export function CardNetworkLogo({network}:{network:string}){
 const logo=logos[network];
 return logo?<span className="inline-flex h-10 min-w-[76px] items-center justify-center rounded-md border border-slate-200 bg-white px-2" title={network}><Image {...logo} alt={network+" payment network"} unoptimized className="object-contain"/></span>:<span className="text-xs text-slate-500">{network}</span>;
}
