import { NextRequest, NextResponse } from "next/server";
import {findLifestyleCityById} from "@/lib/lifestyle-data";
import {getNeighborhoodRents} from "@/lib/neighborhood-rents-server";
export async function GET(req:NextRequest){
  const city=findLifestyleCityById(req.nextUrl.searchParams.get("city")??"");
  if(!city)return NextResponse.json({error:"Unknown city"},{status:400});
  return NextResponse.json(getNeighborhoodRents(city),{headers:{"Cache-Control":"public, max-age=3600"}});
}
