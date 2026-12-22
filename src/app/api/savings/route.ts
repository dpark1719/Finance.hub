import { SAVINGS_ACCOUNTS, SAVINGS_AS_OF } from "@/lib/savings-data.generated";
import { NextResponse } from "next/server";

export async function GET() {
  const sorted = [...SAVINGS_ACCOUNTS].sort((a, b) => b.apy - a.apy);
  return NextResponse.json(sorted, {
    headers: { "X-Data-As-Of": SAVINGS_AS_OF },
  });
}
