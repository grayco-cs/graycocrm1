-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — CASH FLOW FORECAST: the staff-entered parts   (patch CASHFLOW)      safe to run any number of times
-- Supabase → SQL Editor → New query → paste ALL of this → Run. Every line of the check list at the end must say OK.
-- Run it AFTER docs/admin-data.sql (it needs public.gc_is_admin()). docs/office-full-access.sql is optional: when it
-- has run, the office (public.gc_is_office_full()) may use the forecast too, exactly as she already may use the
-- other cash screens; when it has not, the forecast is for admins only.
--
-- What the forecast keeps here (it READS every other record the CRM already has, and never writes to QuickBooks):
--   kind 'recurring'  a recurring expense (label, amount, how often, the day / start date)
--   kind 'manual'     a one-off item in or out (label, amount, date or none)
--   kind 'whatif'     a what-if (delay an item N days, move it, leave it out, "customers pay on the due date")
--   kind 'setting'    id 'setting:low' — the low-balance warning line (ADMINS ONLY may set it)
-- The starting balance is NOT kept here: it is the existing "cash on hand" (gc_cash_anchor in gc_admin_kv).
--
-- Rules: admins (and the office, see above) read / add / change; the low-balance line only admins; nobody deletes
-- through the web (a removed row is archived = true, never purged); the public (anon) key gets nothing.
-- UNDO: drop table public.gc_cashflow;  (the CRM then shows "Run docs/cashflow.sql first" on the forecast again)
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════

do $$
begin
  if to_regprocedure('public.gc_is_admin()') is null then
    raise exception 'Run docs/admin-data.sql first (it makes public.gc_is_admin()), then this file.';
  end if;
end $$;

-- 1. The table ---------------------------------------------------------------------------------------------------
create table if not exists public.gc_cashflow (
  id          text primary key,
  kind        text not null default 'manual',
  data        jsonb not null default '{}'::jsonb,
  archived    boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  text
);
alter table public.gc_cashflow add column if not exists archived   boolean not null default false;
alter table public.gc_cashflow add column if not exists updated_by text;
do $$ begin
  alter table public.gc_cashflow add constraint gc_cashflow_kind_ck check (kind in ('recurring', 'manual', 'whatif', 'setting'));
exception when duplicate_object then null; end $$;

-- 2. "may this person use the forecast?" — admins; the office only when office-full-access.sql has run -------------
create or replace function public.gc_cashflow_office()
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ok boolean := false;
begin
  if to_regprocedure('public.gc_is_office_full()') is null then return false; end if;
  execute 'select public.gc_is_office_full()' into ok;
  return coalesce(ok, false);
end $$;
revoke all on function public.gc_cashflow_office() from public, anon;
grant execute on function public.gc_cashflow_office() to authenticated;

-- 3. The rules ---------------------------------------------------------------------------------------------------
alter table public.gc_cashflow enable row level security;
alter table public.gc_cashflow force row level security;
drop policy if exists gc_cashflow_read   on public.gc_cashflow;
drop policy if exists gc_cashflow_insert on public.gc_cashflow;
drop policy if exists gc_cashflow_update on public.gc_cashflow;
create policy gc_cashflow_read on public.gc_cashflow for select to authenticated
  using (public.gc_is_admin() or public.gc_cashflow_office());
create policy gc_cashflow_insert on public.gc_cashflow for insert to authenticated
  with check (public.gc_is_admin() or (kind <> 'setting' and public.gc_cashflow_office()));
create policy gc_cashflow_update on public.gc_cashflow for update to authenticated
  using (public.gc_is_admin() or (kind <> 'setting' and public.gc_cashflow_office()))
  with check (public.gc_is_admin() or (kind <> 'setting' and public.gc_cashflow_office()));
-- no delete policy and no delete grant: a row is archived, never removed through the web
revoke all on public.gc_cashflow from public, anon, authenticated;
grant select, insert, update on public.gc_cashflow to authenticated;
grant all on public.gc_cashflow to service_role;

-- 4. Check list -------------------------------------------------------------------------------------------------
select 'gc_cashflow table' as "check", case when to_regclass('public.gc_cashflow') is not null then 'OK' else 'MISSING' end as result
union all
select 'row level security on', case when (select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.gc_cashflow'::regclass) then 'OK' else 'OFF' end
union all
select 'three rules (read / insert / update)', case when (select count(*) from pg_policies where schemaname = 'public' and tablename = 'gc_cashflow') = 3 then 'OK' else 'CHECK' end
union all
select 'no delete for staff', case when not has_table_privilege('authenticated', 'public.gc_cashflow', 'DELETE') then 'OK' else 'CHECK' end
union all
select 'nothing for the public key', case when not has_table_privilege('anon', 'public.gc_cashflow', 'SELECT') then 'OK' else 'CHECK' end
union all
select 'office: ' || case when to_regprocedure('public.gc_is_office_full()') is not null then 'may use it (office-full-access.sql has run)' else 'admins only (office-full-access.sql not run)' end, 'OK';
