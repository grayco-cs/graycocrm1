-- ════════════════════════════════════════════════════════════════════════════════════════════════════════
-- GrayCo — FEATURE SWITCHES (patch FEATURES): one plan / entitlement record per company. Safe to run again (idempotent).
-- Run AFTER docs/security-data.sql (needs gc_is_staff and gc_is_admin).
--
--   gc_company_plan      one row per company: tier (starter | pro | enterprise), default_on, modules { <module id>: true | false }
--                        The module list is /features-core.js. GrayCo's row = enterprise + default_on = true + no switches
--                        → EVERYTHING ON (also modules added later). Nothing changes for GrayCo.
--   gc_company_plan_log  append-only history of every change: who, when, before / after. Nobody can edit or delete it.
--
-- Staff may READ the plan (the CRM hides what is off). Only OWNERS (gc_is_admin) may change it — from the browser (RLS) or
-- through the server (netlify/functions/features.js checks the owner rule too). Until this file is run the CRM and the servers
-- treat every module as ON.
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════
do $$
begin
  if to_regprocedure('public.gc_is_staff()') is null or to_regprocedure('public.gc_is_admin()') is null then
    raise exception 'Run docs/security-data.sql first (this file needs gc_is_staff and gc_is_admin).';
  end if;
end $$;

create table if not exists public.gc_company_plan (
  company_id  text primary key,
  tier        text not null default 'starter',
  default_on  boolean not null default false,                -- a NEW company: only what its tier includes is on
  modules     jsonb not null default '{}'::jsonb,            -- an owner's switches { "roofscout": false, ... }
  updated_by  text not null default '',
  updated_at  timestamptz not null default now()
);
alter table public.gc_company_plan drop constraint if exists gc_company_plan_tier_known;
alter table public.gc_company_plan add constraint gc_company_plan_tier_known check (tier in ('starter', 'pro', 'enterprise'));
alter table public.gc_company_plan drop constraint if exists gc_company_plan_modules_object;
alter table public.gc_company_plan add constraint gc_company_plan_modules_object check (jsonb_typeof(modules) = 'object');
alter table public.gc_company_plan enable row level security;

drop policy if exists gc_company_plan_staff_read on public.gc_company_plan;
create policy gc_company_plan_staff_read on public.gc_company_plan for select to authenticated using (public.gc_is_staff());
drop policy if exists gc_company_plan_owner_insert on public.gc_company_plan;
create policy gc_company_plan_owner_insert on public.gc_company_plan for insert to authenticated with check (public.gc_is_admin());
drop policy if exists gc_company_plan_owner_update on public.gc_company_plan;
create policy gc_company_plan_owner_update on public.gc_company_plan for update to authenticated using (public.gc_is_admin()) with check (public.gc_is_admin());
revoke all on public.gc_company_plan from anon;
revoke delete, truncate on public.gc_company_plan from authenticated;   -- archive, never purge: a plan row is never deleted
grant select, insert, update on public.gc_company_plan to authenticated;
grant all on public.gc_company_plan to service_role;

create table if not exists public.gc_company_plan_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  company_id  text not null,
  actor       text not null default '',
  before      jsonb,
  after       jsonb
);
create index if not exists gc_company_plan_log_at on public.gc_company_plan_log (company_id, at desc);
alter table public.gc_company_plan_log enable row level security;
drop policy if exists gc_company_plan_log_owner_read on public.gc_company_plan_log;
create policy gc_company_plan_log_owner_read on public.gc_company_plan_log for select to authenticated using (public.gc_is_admin());
revoke all on public.gc_company_plan_log from anon;
revoke insert, update, delete, truncate on public.gc_company_plan_log from authenticated;
grant select on public.gc_company_plan_log to authenticated;
grant select, insert on public.gc_company_plan_log to service_role;
revoke update, delete, truncate on public.gc_company_plan_log from service_role;   -- append-only, even for the server
grant usage, select on sequence public.gc_company_plan_log_id_seq to service_role;

-- every change from the browser is logged too (the trigger runs as the table owner)
create or replace function public.gc_company_plan_audit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.gc_company_plan_log (company_id, actor, before, after)
  values (new.company_id, coalesce(nullif(new.updated_by, ''), auth.jwt() ->> 'email', 'server'),
          case when tg_op = 'UPDATE' then to_jsonb(old) else null end, to_jsonb(new));
  return new;
end $$;
revoke all on function public.gc_company_plan_audit() from public, anon, authenticated;
drop trigger if exists gc_company_plan_audit on public.gc_company_plan;
create trigger gc_company_plan_audit after insert or update on public.gc_company_plan
  for each row execute function public.gc_company_plan_audit();

-- GrayCo: everything on (first run only — an owner's later switches are never undone by running this file again)
insert into public.gc_company_plan (company_id, tier, default_on, modules, updated_by)
values ('grayco', 'enterprise', true, '{}'::jsonb, 'docs/features.sql')
on conflict (company_id) do nothing;

-- ── checks (every line should say OK) ──
select 'gc_company_plan exists' as check, case when to_regclass('public.gc_company_plan') is not null then 'OK' else 'PROBLEM' end as result
union all select 'gc_company_plan_log exists', case when to_regclass('public.gc_company_plan_log') is not null then 'OK' else 'PROBLEM' end
union all select 'RLS on (plan)', case when (select relrowsecurity from pg_class where oid = 'public.gc_company_plan'::regclass) then 'OK' else 'PROBLEM' end
union all select 'RLS on (log)', case when (select relrowsecurity from pg_class where oid = 'public.gc_company_plan_log'::regclass) then 'OK' else 'PROBLEM' end
union all select 'only owners may change the plan', case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'gc_company_plan' and policyname = 'gc_company_plan_owner_update' and qual like '%gc_is_admin%') then 'OK' else 'PROBLEM' end
union all select 'anon cannot read the plan', case when not has_table_privilege('anon', 'public.gc_company_plan', 'SELECT') then 'OK' else 'PROBLEM' end
union all select 'history is append-only', case when not has_table_privilege('authenticated', 'public.gc_company_plan_log', 'DELETE') then 'OK' else 'PROBLEM' end
union all select 'GrayCo row exists', case when exists (select 1 from public.gc_company_plan where company_id = 'grayco') then 'OK' else 'PROBLEM' end
union all select 'GrayCo: everything on (or an owner changed it on purpose)', case when exists (select 1 from public.gc_company_plan where company_id = 'grayco' and (default_on or modules <> '{}'::jsonb)) then 'OK' else 'PROBLEM' end;
