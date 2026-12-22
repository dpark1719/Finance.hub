-- Daily grade snapshots per watchlist symbol (REVIEW.md Track 2 step 7). Turns the
-- report from point-in-time into a trend ("B → D over 4 months as margins compressed").
-- Populated by the /api/cron/snapshot-grades route (service-role, bypasses RLS — see
-- src/lib/supabase/service.ts), read back through user-scoped RLS like every other table here.

create table public.grade_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  symbol text not null,
  snapshot_date date not null default current_date,
  composite_score int,
  composite_grade text,
  last_price numeric,
  -- Compact per-metric {id: {grade, score}} map — enough for a trend view without a
  -- second table; full detail text isn't re-shown historically, only the current report has it.
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, symbol, snapshot_date)
);

create index grade_snapshots_user_symbol_idx on public.grade_snapshots (user_id, symbol, snapshot_date);

alter table public.grade_snapshots enable row level security;

create policy grade_snapshots_select on public.grade_snapshots for select using (auth.uid() = user_id);
-- No insert/update/delete policies for the anon/authenticated role — rows are written
-- only by the cron route's service-role client, which bypasses RLS entirely.
