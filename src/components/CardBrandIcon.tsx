import Image from "next/image";
import {brandIcon} from "@/lib/card-brands";

/** Decorative, locally hosted brand mark beside explicit, readable text. */
export function CardBrandIcon({label,size=20}:{label:string;size?:number}) {
  const src=brandIcon(label);
  if(!src)return null;
  return <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-sm bg-white p-0.5" style={{width:size+4,height:size+4}}><Image src={src} alt="" width={size} height={size} unoptimized className="max-h-full max-w-full object-contain"/></span>;
}
