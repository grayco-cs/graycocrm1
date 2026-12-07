-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — OWNERS and EXECUTIVES   (patch EXEC)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run. Every line at the end says OK.
-- Run it AFTER docs/security-data.sql, docs/team-roles.sql, docs/role-profiles.sql and docs/marketing-role.sql. If you run
-- one of those again later, run THIS file again after it.
--
-- Owner (12/7): "create a space for admins that are not owners … gms etc that are admins and need admin powers for growth".
--   · OWNER      gc_staff role 'admin', admin_tier empty or 'owner' — every power (GrayCo: Owner 1 / Owner 2; any number).
--   · EXECUTIVE  gc_staff role 'admin', admin_tier 'executive' + a title (General Manager, COO …). The database's admin
--                rules let them in like any admin, EXCEPT the owner-only areas (a switch per Executive, exec_grants):
--                  team · pay · keys · purge (data-entry mode, fresh start, cloud-is-truth, daily backups' restore) · export
--                and NEVER (no switch): who receives the owner alerts (Owner 1 / Owner 2 roles, text alerts, call order), the bank /
--                ACH details, an Owner's record in the people list (e-mail, phone, role, access, status), anyone's admin role.
--   · Sabotage guards: every change an Executive makes to gc_kv is logged here with the version BEFORE it (gc_exec_audit —
--     only Owners read it; nobody but the server writes, edits or clears it). A bulk archive / delete (more than 20 records
--     at once or in 10 minutes, or deleting a whole list) is NOT applied: it is HELD (gc_exec_holds) for an Owner, and the
--     Owners get a text (netlify/functions/exec-watch-scheduled.js). A locked Executive (exec_locked_at) is refused everything.
--   · Secrets (owner 12/7: "ALL secrets … ONLY Owners"): the bank / ACH details are changed only by an Owner (the office and
--     Executives no longer can); the sign-in / token rows a browser must never hold are readable by Owners only.
--   · 🔒 Lock ends every session (gc_exec_end_sessions); an Executive marked terminated / offboarded in Employees is locked at
--     once by the database (Team access off, sessions ended) and the server finishes it (sign-in ban, their API codes, portal, Google).
-- Until this file runs: there are no Executives (no column to hold the tier), every admin is an Owner, nothing changes.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════

do $$
begin
  if to_regprocedure('public.gc_is_admin()') is null or to_regprocedure('public.gc_json_of(jsonb)') is null then
    raise exception 'Run docs/security-data.sql first (this file needs gc_is_admin and gc_json_of).';
  end if;
end $$;

-- 1. the tier on gc_staff ---------------------------------------------------------------------------------------
alter table public.gc_staff add column if not exists admin_tier text;
alter table public.gc_staff add column if not exists exec_title text;
alter table public.gc_staff add column if not exists exec_grants jsonb not null default '{}'::jsonb;
alter table public.gc_staff add column if not exists exec_code text;
alter table public.gc_staff add column if not exists exec_locked_at timestamptz;
alter table public.gc_staff add column if not exists exec_lock_how text;   -- 'admin' | 'sms' | 'terminated' (… '(pending)': the server finishes it)
alter table public.gc_staff drop constraint if exists gc_staff_admin_tier_known;
alter table public.gc_staff add constraint gc_staff_admin_tier_known check (admin_tier is null or admin_tier in ('owner', 'executive'));
alter table public.gc_staff drop constraint if exists gc_staff_exec_is_admin;
alter table public.gc_staff add constraint gc_staff_exec_is_admin check (admin_tier is distinct from 'executive' or role = 'admin');
-- the browser never writes gc_staff (the server functions do, with the service key)
revoke insert, update, delete on public.gc_staff from anon, authenticated;

create or replace function public.gc_is_exec()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.gc_staff s
                 where s.role = 'admin' and s.admin_tier = 'executive'
                   and s.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
create or replace function public.gc_is_owner()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.gc_staff s
                 where s.active and s.role = 'admin' and coalesce(s.admin_tier, 'owner') <> 'executive'
                   and s.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
create or replace function public.gc_exec_can(g text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.gc_is_owner() or exists (select 1 from public.gc_staff s
                 where s.active and s.role = 'admin' and s.admin_tier = 'executive' and s.exec_locked_at is null
                   and coalesce(s.exec_grants ->> g, '') = 'true'
                   and s.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.gc_is_exec(), public.gc_is_owner(), public.gc_exec_can(text) from public, anon;
grant execute on function public.gc_is_exec(), public.gc_is_owner(), public.gc_exec_can(text) to authenticated;

-- 2. the record: what Executives did, and what waits for an Owner ----------------------------------------------
create table if not exists public.gc_exec_audit (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  actor_email text not null,
  actor_code  text,
  actor_title text,
  action      text not null,               -- insert / update / delete / held / export / lock / team:add …
  target      text,                        -- the gc_kv key or what was touched
  cnt         integer not null default 0,  -- records archived or removed by this change
  held        boolean not null default false,
  detail      jsonb not null default '{}'::jsonb,
  before      jsonb                        -- the version before the change (put it back from here)
);
create index if not exists gc_exec_audit_actor_at on public.gc_exec_audit (actor_email, at desc);
alter table public.gc_exec_audit enable row level security;
drop policy if exists gc_exec_audit_owner_read on public.gc_exec_audit;
create policy gc_exec_audit_owner_read on public.gc_exec_audit for select to authenticated using (public.gc_is_owner());
revoke insert, update, delete, truncate on public.gc_exec_audit from anon, authenticated;
grant select on public.gc_exec_audit to authenticated;
grant all on public.gc_exec_audit to service_role;
grant usage, select on sequence public.gc_exec_audit_id_seq to service_role;

create table if not exists public.gc_exec_holds (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  actor_email text not null,
  actor_code  text,
  actor_title text,
  kind        text not null,               -- kv_update / kv_delete / mass_email / mass_text …
  target      text,
  cnt         integer not null default 0,
  payload     jsonb not null default '{}'::jsonb,   -- the change that was NOT applied
  status      text not null default 'held' check (status in ('held', 'approved', 'declined')),
  decided_by  text,
  decided_at  timestamptz,
  alerted_at  timestamptz
);
create index if not exists gc_exec_holds_status on public.gc_exec_holds (status, at desc);
alter table public.gc_exec_holds enable row level security;
drop policy if exists gc_exec_holds_owner_read on public.gc_exec_holds;
create policy gc_exec_holds_owner_read on public.gc_exec_holds for select to authenticated using (public.gc_is_owner());
revoke insert, update, delete, truncate on public.gc_exec_holds from anon, authenticated;
grant select on public.gc_exec_holds to authenticated;
grant all on public.gc_exec_holds to service_role;
grant usage, select on sequence public.gc_exec_holds_id_seq to service_role;

-- 3. which gc_kv keys are owner-only, and for whom ---------------------------------------------------------------
--   'bank'    the bank / ACH details: only an Owner changes them (everyone, office included)
--   'never'   who receives the owner alerts: never an Executive
--   'secret'  sign-in / token rows (they should not be in gc_kv at all): only an Owner reads them
--   'purge' / 'export' / 'pay'  an Executive needs that switch
create or replace function public.gc_exec_key_rule(k text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case
    when k is null then null
    when regexp_replace(k, '__(chunk[0-9]+|manifest)$', '') = 'gc_ach_details' then 'bank'
    when regexp_replace(k, '__(chunk[0-9]+|manifest)$', '') = any (array['gc_owner_roles', 'gc_sms_alerts', 'gc_call_order']) then 'never'
    when k = any (array['grayco_ccam_key', 'gc_cc_token', 'gc_cc_token_backup', 'gc_cc_key_mirror', 'gc_qb_tokens', 'gc_auth_v1',
                        'grayco_ri_drain_token', 'grayco_sb_key', 'gc_sb_key']) or k like 'gcal\_token\_%' then 'secret'
    when k like 'gc\_dailybackup\_%' then 'export'
    when regexp_replace(k, '__(chunk[0-9]+|manifest)$', '') = any (array['gc_automation_pause', 'gc_trust_cloud', 'gc_epoch']) then 'purge'
    when regexp_replace(k, '__(chunk[0-9]+|manifest)$', '') = any (array['gc_owner_draws', 'gc_profit_split', 'gc_owner_pay']) then 'pay'
    else null
  end
$$;
create or replace function public.gc_exec_kv_write_ok(k text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := public.gc_exec_key_rule(k);
begin
  if r is null then return true; end if;
  if r = 'bank' or r = 'secret' then return public.gc_is_owner(); end if;
  if not public.gc_is_exec() then return true; end if;
  if r = 'never' then return false; end if;
  return public.gc_exec_can(r);
end $$;
create or replace function public.gc_exec_kv_read_ok(k text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r text := public.gc_exec_key_rule(k);
begin
  if r is null or r in ('bank', 'never', 'purge', 'pay') then return true; end if;   -- invoices print the bank details
  if r = 'secret' then return public.gc_is_owner(); end if;
  if r = 'export' and public.gc_is_exec() then return public.gc_exec_can('export'); end if;
  return true;
end $$;
revoke all on function public.gc_exec_kv_write_ok(text), public.gc_exec_kv_read_ok(text) from public;
grant execute on function public.gc_exec_kv_write_ok(text), public.gc_exec_kv_read_ok(text), public.gc_exec_key_rule(text) to anon, authenticated;

-- RESTRICTIVE: they narrow the rules already there (gc_staff_all, gc_sec2_*), never widen them
drop policy if exists gc_exec_read on public.gc_kv;
create policy gc_exec_read on public.gc_kv as restrictive for select to public using (public.gc_exec_key_rule(key) is null or public.gc_exec_kv_read_ok(key));
drop policy if exists gc_exec_insert on public.gc_kv;
create policy gc_exec_insert on public.gc_kv as restrictive for insert to public with check (public.gc_exec_key_rule(key) is null or public.gc_exec_kv_write_ok(key));
drop policy if exists gc_exec_update on public.gc_kv;
create policy gc_exec_update on public.gc_kv as restrictive for update to public using (public.gc_exec_key_rule(key) is null or public.gc_exec_kv_write_ok(key)) with check (public.gc_exec_key_rule(key) is null or public.gc_exec_kv_write_ok(key));
drop policy if exists gc_exec_delete on public.gc_kv;
create policy gc_exec_delete on public.gc_kv as restrictive for delete to public using (public.gc_exec_key_rule(key) is null or public.gc_exec_kv_write_ok(key));

-- 4. the watch on every Executive write to gc_kv ----------------------------------------------------------------
create or replace function public.gc_exec_gone(e jsonb)
returns boolean language sql immutable as $$
  select coalesce(e ->> 'archived', '') = 'true' or coalesce(e ->> 'deleted', '') = 'true' or coalesce(e ->> '_deleted', '') = 'true'
      or coalesce(e ->> 'tombstoned', '') = 'true' or lower(coalesce(e ->> 'status', '')) in ('archived', 'deleted')
$$;
-- records newly archived / deleted, plus (not for a piece of a split list) records taken out
create or replace function public.gc_exec_count(o jsonb, n jsonb, piece boolean)
returns integer language sql immutable as $$
  with oe as (select x.e ->> 'id' as id, x.e as e from jsonb_array_elements(case when jsonb_typeof(o) = 'array' then o else '[]'::jsonb end) as x(e)
              where jsonb_typeof(x.e) = 'object' and coalesce(x.e ->> 'id', '') <> ''),
       ne as (select x.e ->> 'id' as id, x.e as e from jsonb_array_elements(case when jsonb_typeof(n) = 'array' then n else '[]'::jsonb end) as x(e)
              where jsonb_typeof(x.e) = 'object' and coalesce(x.e ->> 'id', '') <> '')
  select ((select count(*) from ne join oe on oe.id = ne.id where public.gc_exec_gone(ne.e) and not public.gc_exec_gone(oe.e))
        + (case when piece then 0 else (select count(*) from oe where not exists (select 1 from ne where ne.id = oe.id)) end))::integer
$$;
-- the people list: an Executive never changes an Owner's record, and never gives or takes an admin role
create or replace function public.gc_exec_users_check(o jsonb, n jsonb)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  own text[] := array(select lower(email) from public.gc_staff where role = 'admin' and coalesce(admin_tier, 'owner') <> 'executive');
  f text[] := array['email', 'phone', 'cell', 'mobile', 'role', 'active', 'status', 'payType', 'title', 'jobTitle', 'departed', 'fired', 'deleted', 'archived'];
  oe jsonb; ne jsonb; k text;
begin
  for oe in select x.e from jsonb_array_elements(case when jsonb_typeof(o) = 'array' then o else '[]'::jsonb end) as x(e) where jsonb_typeof(x.e) = 'object' loop
    select x.e into ne from jsonb_array_elements(case when jsonb_typeof(n) = 'array' then n else '[]'::jsonb end) as x(e)
     where jsonb_typeof(x.e) = 'object' and x.e ->> 'id' = oe ->> 'id' limit 1;
    if lower(coalesce(oe ->> 'email', '')) = any (own) then
      if ne is null then raise exception 'An Executive cannot remove an Owner from the people list.' using errcode = '42501'; end if;
      foreach k in array f loop
        if (oe -> k) is distinct from (ne -> k) then raise exception 'An Executive cannot change an Owner''s record (%).', k using errcode = '42501'; end if;
      end loop;
    elsif ne is not null and (lower(coalesce(oe ->> 'role', '')) ~ '^(admin|owner)' or lower(coalesce(ne ->> 'role', '')) ~ '^(admin|owner)')
          and lower(coalesce(oe ->> 'role', '')) is distinct from lower(coalesce(ne ->> 'role', '')) then
      raise exception 'Only an Owner gives or takes the Admin role.' using errcode = '42501';
    end if;
    ne := null;
  end loop;
  for ne in select x.e from jsonb_array_elements(case when jsonb_typeof(n) = 'array' then n else '[]'::jsonb end) as x(e)
             where jsonb_typeof(x.e) = 'object' and lower(coalesce(x.e ->> 'role', '')) ~ '^(admin|owner)' loop
    if not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(o) = 'array' then o else '[]'::jsonb end) as y(e) where y.e ->> 'id' = ne ->> 'id') then
      raise exception 'Only an Owner adds a person with the Admin role.' using errcode = '42501';
    end if;
  end loop;
end $$;
-- the private half of the people list (pay): an Owner's entry needs the "pay" switch
create or replace function public.gc_exec_private_check(o jsonb, n jsonb)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  own text[] := array(select lower(email) from public.gc_staff where role = 'admin' and coalesce(admin_tier, 'owner') <> 'executive');
  ids text[]; i text; ul jsonb;
begin
  if public.gc_exec_can('pay') then return; end if;
  select public.gc_json_of(to_jsonb(k.value)) into ul from public.gc_kv k where k.key = 'users';
  ids := array(select x.e ->> 'id' from jsonb_array_elements(case when jsonb_typeof(ul) = 'array' then ul else '[]'::jsonb end) as x(e)
               where jsonb_typeof(x.e) = 'object' and lower(coalesce(x.e ->> 'email', '')) = any (own));
  foreach i in array coalesce(ids, array[]::text[]) loop
    if (o -> i) is distinct from (n -> i) then raise exception 'Owner pay is owner-only (an Owner can turn it on for you).' using errcode = '42501'; end if;
  end loop;
end $$;

create or replace function public.gc_exec_kv_watch()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me     text := lower(coalesce(auth.jwt() ->> 'email', ''));
  st     public.gc_staff%rowtype;
  k      text;
  ov     jsonb;
  nv     jsonb;
  n      integer := 0;
  recent integer := 0;
  piece  boolean;
  ok_hold boolean;
begin
  if me = '' then return case when tg_op = 'DELETE' then old else new end; end if;
  select * into st from public.gc_staff s where s.email = me and s.role = 'admin' and s.admin_tier = 'executive' limit 1;
  if not found then return case when tg_op = 'DELETE' then old else new end; end if;
  if st.exec_locked_at is not null or not st.active then raise exception 'This Executive is locked.' using errcode = '42501'; end if;
  k := case when tg_op = 'DELETE' then old.key else new.key end;
  if tg_op = 'INSERT' then
    if exists (select 1 from public.gc_kv x where x.key = new.key) then return new; end if;   -- an upsert: the UPDATE step decides
  else
    ov := public.gc_json_of(to_jsonb(old.value));
  end if;
  if tg_op <> 'DELETE' then nv := public.gc_json_of(to_jsonb(new.value)); end if;
  if tg_op = 'UPDATE' and ov is not distinct from nv then return new; end if;
  if k = 'users' and tg_op <> 'DELETE' then perform public.gc_exec_users_check(ov, nv); end if;
  if k = 'users' and tg_op = 'DELETE' then raise exception 'An Executive cannot delete the people list.' using errcode = '42501'; end if;
  if k = 'users_private' then perform public.gc_exec_private_check(ov, coalesce(nv, '{}'::jsonb)); end if;
  piece := k ~ '__(chunk[0-9]+|manifest)$';
  if tg_op = 'DELETE' then
    if not piece and jsonb_typeof(ov) = 'array' then
      n := (select count(*) from jsonb_array_elements(ov) as x(e) where jsonb_typeof(x.e) = 'object' and coalesce(x.e ->> 'id', '') <> '');
    end if;
  elsif tg_op = 'UPDATE' then
    n := public.gc_exec_count(ov, nv, piece);
  end if;
  if n > 0 then
    select exists (select 1 from public.gc_exec_holds h where h.actor_email = me and h.status = 'approved' and h.kind like 'kv\_%'
                     and h.decided_at > now() - interval '1 hour') into ok_hold;
    select coalesce(sum(a.cnt), 0) into recent from public.gc_exec_audit a
     where a.actor_email = me and a.at > now() - interval '10 minutes' and a.cnt > 0 and not a.held;
    if not ok_hold and (tg_op = 'DELETE' or n > 20 or recent + n > 20) then
      insert into public.gc_exec_holds (actor_email, actor_code, actor_title, kind, target, cnt, payload)
      values (me, st.exec_code, st.exec_title, 'kv_' || lower(tg_op), k, n, jsonb_build_object('op', lower(tg_op), 'key', k, 'value', nv));
      insert into public.gc_exec_audit (actor_email, actor_code, actor_title, action, target, cnt, held, before)
      values (me, st.exec_code, st.exec_title, 'held', k, n, true, ov);
      return null;   -- NOT applied: an Owner decides (⚙ Admin → 🧾 Executive activity)
    end if;
  end if;
  insert into public.gc_exec_audit (actor_email, actor_code, actor_title, action, target, cnt, before)
  values (me, st.exec_code, st.exec_title, lower(tg_op), k, n, ov);
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.gc_exec_kv_watch(), public.gc_exec_users_check(jsonb, jsonb), public.gc_exec_private_check(jsonb, jsonb) from public, anon, authenticated;
drop trigger if exists gc_exec_kv_watch on public.gc_kv;
create trigger gc_exec_kv_watch before insert or update or delete on public.gc_kv
  for each row execute function public.gc_exec_kv_watch();
-- (Postgres runs BEFORE triggers by name: gc_exec_kv_watch sees the people list before gc_kv_users_guard splits it.)

-- 5. 🔒 a lock ends every session (owner 12/7: "revokes their Supabase sessions everywhere") ------------------------------
-- Called by the server (netlify/functions/_lib/exec.js lock) with the service key, and by the trigger below. Every refresh token
-- of that person is revoked and every session row removed, so no open tab can renew its sign-in. Never an Owner.
create or replace function public.gc_exec_end_sessions(p_email text)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text; n integer := 0; m integer := 0;
begin
  if exists (select 1 from public.gc_staff s where s.email = lower(p_email) and s.role = 'admin' and coalesce(s.admin_tier, 'owner') <> 'executive') then
    return -2;   -- an Owner: never
  end if;
  if to_regclass('auth.users') is null then return -1; end if;
  execute 'select id::text from auth.users where lower(email) = lower($1) limit 1' into uid using p_email;
  if uid is null then return 0; end if;
  if to_regclass('auth.refresh_tokens') is not null then
    execute 'update auth.refresh_tokens set revoked = true where user_id::text = $1 and revoked is not true' using uid;
    get diagnostics n = row_count;
  end if;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id::text = $1' using uid;
    get diagnostics m = row_count;
  end if;
  return n + m;
end $$;
revoke all on function public.gc_exec_end_sessions(text) from public, anon, authenticated;
grant execute on function public.gc_exec_end_sessions(text) to service_role;

-- 6. an Executive marked terminated / offboarded in Employees → locked at once, by whoever saved it -------------------------
-- (owner 12/7: "when an Owner sets an Executive's status to terminated … lock is applied automatically"). The people list is
-- data: status terminated / offboarded / fired / let go / departed / former, or terminated / departed / fired / letGo /
-- offboarded true (Payroll → Offboarding sets departed).
-- Here: Team access off (gc_staff active false, exec_locked_at), every session ended, recorded. The server finishes the lock
-- within 10 minutes or as soon as an Owner opens ⚙ Admin (sign-in ban, their API codes / portal / Google off, the Owners' text).
create or replace function public.gc_exec_let_go(u jsonb)
returns boolean language sql immutable as $$
  select coalesce(u ->> 'status', '') ~* '^\s*(terminated|offboarded|fired|let go|departed|former)\s*$'
      or coalesce(u ->> 'terminated', '') = 'true' or coalesce(u ->> 'departed', '') = 'true'
      or coalesce(u ->> 'fired', '') = 'true' or coalesce(u ->> 'letGo', '') = 'true'
      or coalesce(u ->> 'offboarded', '') = 'true';
$$;
create or replace function public.gc_exec_users_after()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; st record;
begin
  if new.key <> 'users' then return null; end if;
  v := public.gc_json_of(to_jsonb(new.value));
  if jsonb_typeof(v) <> 'array' then return null; end if;
  for st in
    select s.email from public.gc_staff s
     where s.admin_tier = 'executive' and s.role = 'admin' and s.exec_locked_at is null
       and exists (select 1 from jsonb_array_elements(v) as x(e)
                    where jsonb_typeof(x.e) = 'object' and lower(coalesce(x.e ->> 'email', '')) = s.email and public.gc_exec_let_go(x.e))
  loop
    update public.gc_staff set active = false, exec_locked_at = now(), exec_lock_how = 'terminated (pending)' where email = st.email;
    perform public.gc_exec_end_sessions(st.email);
    insert into public.gc_exec_audit (actor_email, action, target, cnt, detail)
    values (lower(coalesce(auth.jwt() ->> 'email', 'server')), 'lock', st.email, 0, jsonb_build_object('how', 'terminated', 'by', 'database'));
  end loop;
  return null;
end $$;
revoke all on function public.gc_exec_users_after(), public.gc_exec_let_go(jsonb) from public, anon, authenticated;
drop trigger if exists gc_exec_users_after on public.gc_kv;
create trigger gc_exec_users_after after insert or update on public.gc_kv
  for each row when (new.key = 'users') execute function public.gc_exec_users_after();

notify pgrst, 'reload schema';

-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- CHECK LIST — every line should say OK
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
select 'gc_staff has the tier columns' as check,
       case when (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'gc_staff'
                  and column_name in ('admin_tier', 'exec_title', 'exec_grants', 'exec_code', 'exec_locked_at')) = 5 then 'OK' else 'PROBLEM' end as result
union all
select 'today''s admins are Owners (none is an Executive by accident)',
       case when not exists (select 1 from public.gc_staff where admin_tier = 'executive' and exec_title is null) then 'OK' else 'PROBLEM' end
union all
select 'the Executive activity log exists (Owners read it, nobody edits it)',
       case when to_regclass('public.gc_exec_audit') is not null and to_regclass('public.gc_exec_holds') is not null then 'OK' else 'PROBLEM' end
union all
select 'the watch is on every gc_kv write',
       case when exists (select 1 from pg_trigger where tgname = 'gc_exec_kv_watch' and not tgisinternal) then 'OK' else 'PROBLEM' end
union all
select 'owner alert routing is owner-only', case when public.gc_exec_key_rule('gc_owner_roles') = 'never' then 'OK' else 'PROBLEM' end
union all
select 'bank details are owner-only to change', case when public.gc_exec_key_rule('gc_ach_details') = 'bank' then 'OK' else 'PROBLEM' end
union all
select 'a lock ends every session (server only)',
       case when to_regprocedure('public.gc_exec_end_sessions(text)') is not null
             and not has_function_privilege('authenticated', 'public.gc_exec_end_sessions(text)', 'execute') then 'OK' else 'PROBLEM' end
union all
select 'an Executive marked terminated is locked at once',
       case when exists (select 1 from pg_trigger where tgname = 'gc_exec_users_after' and not tgisinternal) then 'OK' else 'PROBLEM' end
union all
select 'counting: one archived + one removed = 2',
       case when public.gc_exec_count('[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb, '[{"id":"a","archived":true},{"id":"c"}]'::jsonb, false) = 2 then 'OK' else 'PROBLEM' end;
