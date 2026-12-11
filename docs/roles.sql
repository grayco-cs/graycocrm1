-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — CREATED ROLES + ORDER OF IMPORTANCE   (patch ROLEADMIN)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run.
-- Run it AFTER docs/security-data.sql and docs/team-roles.sql (and again if either is run later).
--
-- ⚙ Admin → Admin settings → 👥 Team roles → 🧩 Roles keeps the roles an Admin creates and their order in ONE gc_kv key,
-- "gc_roles". Everyone signed in reads it (names, flags, the rank); only an Admin (gc_staff role 'admin') may change it:
-- the key gets the class 'adminwrite' (public.gc_kv_class). The CRM page already never sends a non-admin's write of it.
-- This adds 'gc_roles' to the adminwrite list of the gc_kv_class() that is installed now — every other key keeps its class.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare d text;
begin
  if to_regprocedure('public.gc_kv_class(text)') is null then
    raise exception 'ROLEADMIN: run docs/security-data.sql and docs/team-roles.sql first';
  end if;
  d := pg_get_functiondef('public.gc_kv_class(text)'::regprocedure);
  if position('''gc_roles''' in d) = 0 then
    d := replace(d, '''gc_senior_pm'', ''gc_team_settings'', ''gc_reassign_log''', '''gc_senior_pm'', ''gc_team_settings'', ''gc_reassign_log'', ''gc_roles''');
    if position('''gc_roles''' in d) = 0 then
      raise exception 'ROLEADMIN: the adminwrite list was not found — run docs/team-roles.sql first, then this file';
    end if;
    execute d;
  end if;
end $$;
revoke all on function public.gc_kv_class(text) from public;
grant execute on function public.gc_kv_class(text) to anon, authenticated;

-- check list: every line should say OK
select 'created roles are admin-written' as check,
       case when public.gc_kv_class('gc_roles') = 'adminwrite' then 'OK' else 'PROBLEM' end as result
union all
select 'Senior PM key still admin-written', case when public.gc_kv_class('gc_senior_pm') = 'adminwrite' then 'OK' else 'PROBLEM' end
union all
select 'ordinary lists still staff', case when public.gc_kv_class('projects') = 'staff' then 'OK' else 'PROBLEM' end;
