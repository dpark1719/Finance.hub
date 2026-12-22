import { gradeBacktest, type GradeSnapshot } from "@/lib/grade-backtest";
import { getSessionUser } from "@/lib/me/require-user";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { NextResponse, type NextRequest } from "next/server";

/** Evaluates current-method watchlist snapshots without overlapping windows. */
export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured" }, { status: 503 });
  }
  const { user, supabase } = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const horizonDays = Math.max(7, Math.min(365, Number(req.nextUrl.searchParams.get("horizonDays")) || 30));

  const { data, error } = await supabase
    .from("grade_snapshots")
    .select("symbol, snapshot_date, composite_score, composite_grade, last_price, metrics")
    .eq("user_id", user.id)
    .order("snapshot_date", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(gradeBacktest((data ?? []) as GradeSnapshot[], horizonDays));
}
