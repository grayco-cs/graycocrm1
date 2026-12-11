-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — 🎯 BID FIT PROFILE   (patch BIDFULL)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run.
-- Run it AFTER docs/security-data.sql, docs/team-roles.sql and docs/roles.sql (and again if any is run later).
--
-- ⚙ Admin → Admin settings → 🎯 Bid fit profile keeps the two profiles (as a sub / as prime) in ONE gc_kv key,
-- "gc_bid_fit_profile". Everyone signed in reads it (the fit scores); only an Admin (gc_staff role 'admin') may change it:
-- the key gets the class 'adminwrite' (public.gc_kv_class). The CRM page already never sends a non-admin's write of it.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare d text;
begin
  if to_regprocedure('public.gc_kv_class(text)') is null then
    raise exception 'BIDFULL: run docs/security-data.sql, docs/team-roles.sql and docs/roles.sql first';
  end if;
  d := pg_get_functiondef('public.gc_kv_class(text)'::regprocedure);
  if position('''gc_bid_fit_profile''' in d) = 0 then
    d := replace(d, '''gc_reassign_log'', ''gc_roles''', '''gc_reassign_log'', ''gc_roles'', ''gc_bid_fit_profile''');
    if position('''gc_bid_fit_profile''' in d) = 0 then
      raise exception 'BIDFULL: the adminwrite list was not found — run docs/roles.sql first, then this file';
    end if;
    execute d;
  end if;
end $$;
revoke all on function public.gc_kv_class(text) from public;
grant execute on function public.gc_kv_class(text) to anon, authenticated;

-- check list: every line should say OK
select 'bid fit profile is admin-written' as check,
       case when public.gc_kv_class('gc_bid_fit_profile') = 'adminwrite' then 'OK' else 'PROBLEM' end as result
union all
select 'created roles still admin-written', case when public.gc_kv_class('gc_roles') = 'adminwrite' then 'OK' else 'PROBLEM' end
union all
select 'ordinary lists still staff', case when public.gc_kv_class('projects') = 'staff' then 'OK' else 'PROBLEM' end;
