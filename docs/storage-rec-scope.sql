-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — STORAGE, STAGE 2d: EACH PERSON GETS ONLY THEIR OWN WORK   (patch SCOPESTORE)
--
--   ██ RUN THIS ONLY AFTER EVERY COMPUTER AND PHONE IS ON A BUILD WITH gc_rec_write (stage 2c). ██
--   An older build still reads and saves whole lists in gc_kv; after this file a PM's old build would see no jobs at all.
--   The build check (version.txt, the "Updating…" stale gate) makes every open CRM reload to the new build — wait until
--   Admin → 🗄 Storage shows every signed-in person on the new build (or a day after the release), and gc_rec_write has been
--   ON for everyone for at least a day with a clean shadow report (select * from gc_rec_shadow_check()).
--
-- Safe to run any number of times. Run AFTER docs/storage-rec.sql and docs/storage-rec-writeback.sql.
-- Who sees what (by ROLE / gc_staff profile — never by a name):
--   Admin (gc_staff role admin)              everything.
--   Office (profile office, or scope_all)    everything except the admin-only / payroll classes (as today).
--   PM / APM / estimator / super / field / insurance (incl. Senior PMs)
--                                            only records they are on (who[] has their e-mail), a job's schedule / documents /
--                                            estimates / invoices / change orders / expenses with it, PLUS the 🙋 Unclaimed leads
--                                            cards (kind leadq: open, unassigned HOMEOWNER leads, never commercial bids) for
--                                            PM / APM / estimator / insurance profiles, so anyone can claim one.
--   Marketing Manager (profile marketing)    only the marketing kinds: all Google LSA leads, ALL jobs (active, finished, closed)
--                                            and ALL their photos, with money fields (contract amounts, invoices, payments, pay)
--                                            and customer phone / e-mail on jobs removed. His gc_kv read rule
--                                            (gc_mm_read: gc_company_address, gc_epoch, gc_mkt_admin, gc_automation_pause, customers)
--                                            is unchanged.
--   Anyone whose profile we do not know      company-wide, as today (never scoped by accident).
--   Customer / sub portals                   unchanged (server functions, service key).
-- gc_staff.scope_all (default false): true = sees the whole company like the office. The office gets true here; nobody else.
-- The lists kept in gc_rec (projects, leads, schedule, projectDocs, estimates, invs, cos, expenses and their pieces) are LOCKED
-- in gc_kv for scoped people (restrictive rule gc_scope_kv_lock): they read and save them only through gc_rec. Server functions
-- (service key) and admins / office are not affected.
-- UNDO: the block at the bottom puts the stage-2a rule back (everyone reads every record, by class) and lifts the lock.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. scope_all --------------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gc_staff' and column_name = 'scope_all') then
    alter table public.gc_staff add column scope_all boolean not null default false;
    alter table public.gc_staff add column if not exists profile text;
    update public.gc_staff set scope_all = true where profile = 'office';   -- first run only: the office sees the company
    raise notice 'gc_staff.scope_all added; office profiles set to true';
  end if;
end $$;

-- 2. who is scoped ----------------------------------------------------------------------------------
create or replace function public.gc_me_scoped()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.gc_staff s
                 where s.active and s.role <> 'admin' and not coalesce(s.scope_all, false)
                   and lower(coalesce(s.profile, '')) in ('estimator', 'pm', 'apm', 'super', 'field', 'insurance')
                   and s.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
create or replace function public.gc_me_taker()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.gc_staff s
                 where s.active and lower(coalesce(s.profile, '')) in ('estimator', 'pm', 'apm', 'insurance')
                   and s.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.gc_me_scoped(), public.gc_me_taker() from public, anon;
grant execute on function public.gc_me_scoped(), public.gc_me_taker() to authenticated;

-- 3. the read rule (the policies of storage-rec.sql call this function) -------------------------------
create or replace function public.gc_rec_can_read(p_kind text, p_who text[], p_cls text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when not public.gc_rec_cls_ok(p_cls) then false
    when p_cls = 'mkt' then true                                             -- admins + the Marketing Manager (cls_ok)
    when public.gc_is_marketing() then false
    when public.gc_me_scoped() then (p_kind = 'leadq' and public.gc_me_taker()) or public.gc_rec_kind_shared(p_kind) or public.gc_my_email() = any (p_who)
    else true                                                                -- admins, office, unknown roles
  end;
$$;
-- writes: a scoped person writes only rows that name them (gc_rec_put checks the row as it WAS, so handing a job on works)
create or replace function public.gc_rec_can_write(p_kind text, p_who text[], p_cls text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.gc_is_staff() and p_kind not in ('leadq', 'mktlead', 'mktjob', 'mktdoc')
     and (case when p_cls in ('admin', 'adminwrite') then public.gc_is_admin() when p_cls = 'payroll' then public.gc_can_payroll() else true end)
     and (not public.gc_me_scoped() or public.gc_rec_kind_shared(p_kind) or public.gc_my_email() = any (p_who) or coalesce(array_length(p_who, 1), 0) = 0);
$$;
-- (a scoped person may add a NEW record that names nobody yet — e.g. a lead typed in before it is assigned; the stamp then
--  computes who[] and the insert rule checks it. To forbid that, drop the last "or …" above.)

-- 4. gc_kv: the record lists are locked for scoped people ----------------------------------------------
create or replace function public.gc_rec_exploded_key(k text)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(coalesce(k, ''), '__(chunk[0-9]+|manifest)$', '') in ('projects', 'leads', 'schedule', 'projectDocs', 'estimates', 'invs', 'cos', 'expenses', 'customers', 'subs', 'vendors');
$$;
grant execute on function public.gc_rec_exploded_key(text) to authenticated;
drop policy if exists gc_scope_kv_lock on public.gc_kv;
create policy gc_scope_kv_lock on public.gc_kv as restrictive for all to authenticated
  using (not public.gc_rec_exploded_key(key) or not public.gc_me_scoped())
  with check (not public.gc_rec_exploded_key(key) or not public.gc_me_scoped());
-- the ping table follows the same rule (a scoped person is not told when the company job list changes)
drop policy if exists gc_ping_read on public.gc_kv_ping;
create policy gc_ping_read on public.gc_kv_ping for select to authenticated
  using (public.gc_is_staff() and public.gc_kv_can_read(key) and (not public.gc_rec_exploded_key(key) or not public.gc_me_scoped()));

-- check list
select 'scope_all column' as check, case when exists (select 1 from information_schema.columns where table_name = 'gc_staff' and column_name = 'scope_all') then 'OK' else 'PROBLEM' end as result
union all select 'gc_kv lock for scoped people', case when exists (select 1 from pg_policies where tablename = 'gc_kv' and policyname = 'gc_scope_kv_lock' and permissive = 'RESTRICTIVE') then 'OK' else 'PROBLEM' end
union all select 'scoped people (count)', (select count(*)::text from public.gc_staff s where s.active and s.role <> 'admin' and not s.scope_all and lower(coalesce(s.profile, '')) in ('estimator', 'pm', 'apm', 'super', 'field', 'insurance'))
union all select 'company-wide staff (count)', (select count(*)::text from public.gc_staff s where s.active and (s.role = 'admin' or s.scope_all or lower(coalesce(s.profile, '')) not in ('estimator', 'pm', 'apm', 'super', 'field', 'insurance')));

-- ═══ UNDO (select from here to the end and run) — everyone reads every record again (by class), the lock is lifted ══════
-- drop policy if exists gc_scope_kv_lock on public.gc_kv;
-- drop policy if exists gc_ping_read on public.gc_kv_ping;
-- create policy gc_ping_read on public.gc_kv_ping for select to authenticated using (public.gc_is_staff() and public.gc_kv_can_read(key));
-- create or replace function public.gc_rec_can_read(p_kind text, p_who text[], p_cls text)
--   returns boolean language sql stable security definer set search_path = public, pg_temp as $f$ select public.gc_rec_cls_ok(p_cls); $f$;
-- create or replace function public.gc_rec_can_write(p_kind text, p_who text[], p_cls text)
--   returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
--   select public.gc_is_staff() and p_kind not in ('leadq', 'mktlead', 'mktjob', 'mktdoc')
--      and (case when p_cls in ('admin', 'adminwrite') then public.gc_is_admin() when p_cls = 'payroll' then public.gc_can_payroll() else true end); $f$;
-- (the scope_all column stays; it does nothing without this file)
