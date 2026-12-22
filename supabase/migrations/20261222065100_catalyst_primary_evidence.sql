-- Public market documents only. Service-role access; no client or anonymous access.
create table if not exists public.catalyst_primary_evidence (
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.-]{0,8}$'),
  session_date date not null,
  market_time bigint not null,
  checked_at timestamptz not null default now(),
  documents jsonb not null default '[]'::jsonb check (jsonb_typeof(documents)='array'),
  sec_status text not null,
  issuer_status text not null,
  primary key (symbol, session_date)
);
alter table public.catalyst_primary_evidence enable row level security;
revoke all on public.catalyst_primary_evidence from anon, authenticated;
grant select, insert, update, delete on public.catalyst_primary_evidence to service_role;
create table if not exists public.catalyst_refresh_control (
  id integer primary key check (id=1),
  lease_until timestamptz not null default '-infinity',
  sec_pause_until timestamptz not null default '-infinity',
  last_started timestamptz,
  last_finished timestamptz,
  last_result jsonb
);
insert into public.catalyst_refresh_control(id) values (1) on conflict do nothing;
alter table public.catalyst_refresh_control enable row level security;
revoke all on public.catalyst_refresh_control from anon,authenticated;
grant select, update on public.catalyst_refresh_control to service_role;
-- Atomic, global worker lease to keep fair-access limits shared across requests.
create or replace function public.claim_catalyst_refresh()
returns boolean language sql security invoker set search_path='' as $$
  with claimed as (update public.catalyst_refresh_control
    set lease_until=now()+interval '3 minutes',last_started=now()
    where id=1 and lease_until<now() returning 1)
  select exists(select 1 from claimed);
$$;
revoke all on function public.claim_catalyst_refresh() from public,anon,authenticated;
grant execute on function public.claim_catalyst_refresh() to service_role;
