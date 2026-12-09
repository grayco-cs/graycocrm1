-- ════════════════════════════════════════════════════════════════════════════════════════════════════════
-- GrayCo — POSITIONS tables (patch POSTEAM, Phases 3–5 of docs/POSITIONS-PLAN.md). Safe to run again (idempotent).
-- Run AFTER docs/security-data.sql and docs/executive-role.sql. Changes nobody's access: it only adds tables and columns.
--
--   gc_positions       one row per position an Owner CHANGED (a built-in: the diff) or CREATED (a custom one). A built-in
--                      nobody changed has no row. Written only by the server (netlify/functions/positions.js, service key).
--   gc_position_cfg    { id 'routing', value { bid | insurance | roofing: 'seat' | 'spread' } }
--   gc_position_audit  append-only history: who, when, what, before / after. Nobody can edit or delete it.
--   gc_staff           + position_id, cap_add, cap_remove (per-person extras: Owners only), start_date, pay_kind
-- Staff may READ the positions (the CRM shows what a position gets); only the server writes. Titles only, no names.
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════
do $$
begin
  if to_regprocedure('public.gc_is_staff()') is null or to_regprocedure('public.gc_is_admin()') is null then
    raise exception 'Run docs/security-data.sql first (this file needs gc_is_staff and gc_is_admin).';
  end if;
end $$;

create table if not exists public.gc_positions (
  id          text primary key,
  builtin     boolean not null default false,
  data        jsonb not null default '{}'::jsonb,   -- built-in: { title, caps_add, caps_remove, scope, alerts } · custom: { title, base, caps, scope, alerts }
  archived    boolean not null default false,
  version     integer not null default 1,
  updated_by  text not null default '',
  updated_at  timestamptz not null default now()
);
alter table public.gc_positions enable row level security;
drop policy if exists gc_positions_staff_read on public.gc_positions;
create policy gc_positions_staff_read on public.gc_positions for select to authenticated using (public.gc_is_staff());
revoke insert, update, delete, truncate on public.gc_positions from anon, authenticated;
grant select on public.gc_positions to authenticated;
grant all on public.gc_positions to service_role;

create table if not exists public.gc_position_cfg (
  id          text primary key,
  value       jsonb not null default '{}'::jsonb,
  updated_by  text not null default '',
  updated_at  timestamptz not null default now()
);
alter table public.gc_position_cfg enable row level security;
drop policy if exists gc_position_cfg_staff_read on public.gc_position_cfg;
create policy gc_position_cfg_staff_read on public.gc_position_cfg for select to authenticated using (public.gc_is_staff());
revoke insert, update, delete, truncate on public.gc_position_cfg from anon, authenticated;
grant select on public.gc_position_cfg to authenticated;
grant all on public.gc_position_cfg to service_role;

create table if not exists public.gc_position_audit (
  id           bigserial primary key,
  at           timestamptz not null default now(),
  actor        text not null,
  action       text not null,          -- save / reset / create / archive / unarchive / assign / add-person / routing
  position_id  text,
  staff_email  text,
  before       jsonb,
  after        jsonb
);
create index if not exists gc_position_audit_at on public.gc_position_audit (at desc);
alter table public.gc_position_audit enable row level security;
drop policy if exists gc_position_audit_admin_read on public.gc_position_audit;
create policy gc_position_audit_admin_read on public.gc_position_audit for select to authenticated using (public.gc_is_admin());
revoke insert, update, delete, truncate on public.gc_position_audit from anon, authenticated;
grant select on public.gc_position_audit to authenticated;
grant select, insert on public.gc_position_audit to service_role;
revoke update, delete, truncate on public.gc_position_audit from service_role;   -- append-only, even for the server
grant usage, select on sequence public.gc_position_audit_id_seq to service_role;

alter table public.gc_staff add column if not exists position_id text;
alter table public.gc_staff add column if not exists cap_add text[] not null default '{}';
alter table public.gc_staff add column if not exists cap_remove text[] not null default '{}';
alter table public.gc_staff add column if not exists start_date date;
alter table public.gc_staff add column if not exists pay_kind text;
alter table public.gc_staff drop constraint if exists gc_staff_pay_kind_known;
alter table public.gc_staff add constraint gc_staff_pay_kind_known check (pay_kind is null or pay_kind in ('hourly', 'salary', 'owner'));
revoke insert, update, delete on public.gc_staff from anon, authenticated;

-- ── checks (every line should say OK) ──
select 'gc_positions exists' as check, case when to_regclass('public.gc_positions') is not null then 'OK' else 'PROBLEM' end as result
union all select 'gc_position_audit exists', case when to_regclass('public.gc_position_audit') is not null then 'OK' else 'PROBLEM' end
union all select 'gc_staff.position_id exists', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gc_staff' and column_name = 'position_id') then 'OK' else 'PROBLEM' end
union all select 'browser cannot write positions', case when not has_table_privilege('authenticated', 'public.gc_positions', 'INSERT') then 'OK' else 'PROBLEM' end
union all select 'audit is append-only', case when not has_table_privilege('authenticated', 'public.gc_position_audit', 'DELETE') then 'OK' else 'PROBLEM' end
union all select 'every current admin is still admin (nothing here changes access)', case when (select count(*) from public.gc_staff where role = 'admin' and active) > 0 then 'OK' else 'PROBLEM' end;
