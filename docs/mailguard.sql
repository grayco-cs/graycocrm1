-- GrayCo — 🛡 Mail & attack guard (patch MAILGUARD). Run once in Supabase → SQL editor. Safe to run twice.
--
--   gc_guard_kv    the guard's private state: quarantine list, blocks, incidents, approved senders, settings.
--                  RLS ON and NO policies → only the server (service key) can read or write it. Nobody signed in to the
--                  CRM, the portal or the website can read it directly (Admin → 🛡 Security reads it through the server).
--   gc_guard_hits  shared counters for the rate limits (one row per key per time window), so every server instance sees
--                  the same counts. RLS ON, no policies.
--   gc_guard_hit() adds to one counter and returns the new count in ONE atomic step (no lost counts under a flood).
--                  Only the service role may run it.
--
-- Until this runs the guard still works: its state lives in gc_kv (as other CRM features do) and the counters are kept
-- per server instance only (weaker during a flood). Admin → 🛡 Security says "Run docs/mailguard.sql first".

create table if not exists public.gc_guard_kv (
  key        text primary key,
  value      jsonb,
  updated_at timestamptz not null default now()
);
alter table public.gc_guard_kv enable row level security;
revoke all on public.gc_guard_kv from anon, authenticated;

create table if not exists public.gc_guard_hits (
  k       text   not null,
  bucket  bigint not null,
  n       integer not null default 0,
  at      timestamptz not null default now(),
  primary key (k, bucket)
);
alter table public.gc_guard_hits enable row level security;
revoke all on public.gc_guard_hits from anon, authenticated;
create index if not exists gc_guard_hits_at on public.gc_guard_hits (at);

create or replace function public.gc_guard_hit(p_k text, p_win integer, p_n integer default 1)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  b bigint := floor(extract(epoch from now()) / greatest(p_win, 1));
  out_n integer;
begin
  insert into public.gc_guard_hits (k, bucket, n, at) values (left(p_k, 200), b, greatest(p_n, 0), now())
  on conflict (k, bucket) do update set n = public.gc_guard_hits.n + greatest(p_n, 0), at = now()
  returning n into out_n;
  -- old windows are tidied now and then (counters only — nothing anyone typed)
  if random() < 0.002 then
    delete from public.gc_guard_hits where at < now() - interval '40 days';
  end if;
  return out_n;
end $$;
revoke all on function public.gc_guard_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.gc_guard_hit(text, integer, integer) to service_role;

-- OK checks (each line should say true)
select 'gc_guard_kv RLS on' as check, relrowsecurity as ok from pg_class where relname = 'gc_guard_kv'
union all
select 'gc_guard_hits RLS on', relrowsecurity from pg_class where relname = 'gc_guard_hits'
union all
select 'gc_guard_hit() exists', exists(select 1 from pg_proc where proname = 'gc_guard_hit');

-- ── RECOVERY (only if every Admin is locked out of the CRM by the guard) ─────────────────────────────────────────────
-- The app has no bypass on purpose. An owner with the Supabase dashboard can lift blocks here, then unblock the rest in
-- Admin → 🛡 Security. Remove the leading "-- " of ONE line and run it.
--   lift every ACCOUNT lock (staff and portal logins), keep IP / sender / domain blocks:
-- update public.gc_guard_kv set value = coalesce((select jsonb_object_agg(k, v) from jsonb_each(value) e(k, v) where k not like 'acct:%'), '{}'::jsonb), updated_at = now() where key = 'mg_blocks';
--   lift EVERY block (accounts, IPs, senders, domains):
-- update public.gc_guard_kv set value = '{}'::jsonb, updated_at = now() where key = 'mg_blocks';
--   before this file was run the guard kept its state in gc_kv — the same lines with public.gc_kv instead of public.gc_guard_kv.
-- Supabase's own sign-in lockout (Authentication → Rate limits) is separate: it ends by itself after its window.
