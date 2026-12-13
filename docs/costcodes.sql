-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — 💲 COST CODES: the cost-code list is admin-written   (patch COSTCODES)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run.
-- Run it AFTER docs/security-data.sql (and again if security-data.sql, roles.sql, training.sql or any other file that
-- rewrites public.gc_kv_class is run later).
--
-- The cost-code list and the early-warning settings (threshold % and the "spent ahead of complete" margin) live in ONE
-- gc_kv key, "gc_cost_codes". Every signed-in staff member reads it (the job screens need the names); only an Admin
-- (gc_staff role 'admin') may change it: the key gets the class 'adminwrite' (public.gc_kv_class). No new table, no data
-- is changed or deleted. Until this runs the CRM page itself already only lets an admin save the list.
-- Row level security stays on gc_kv exactly as security-data.sql / security-lockdown.sql set it.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare d text;
begin
  if to_regprocedure('public.gc_kv_class(text)') is null then
    raise exception 'COSTCODES: run docs/security-data.sql first, then this file';
  end if;
  d := pg_get_functiondef('public.gc_kv_class(text)'::regprocedure);
  if position('''gc_cost_codes''' in d) = 0 then
    -- the admin-write list always starts with gc_ach_details (security-data.sql and every later version)
    d := replace(d, '''gc_ach_details'', ', '''gc_ach_details'', ''gc_cost_codes'', ');
    if position('''gc_cost_codes''' in d) = 0 then
      raise exception 'COSTCODES: the admin-write list was not found in gc_kv_class — run docs/security-data.sql first, then this file';
    end if;
    execute d;
  end if;
end $$;
revoke all on function public.gc_kv_class(text) from public;
grant execute on function public.gc_kv_class(text) to anon, authenticated;

-- check list: every line should say OK
select 'cost-code list is admin-written' as check,
       case when public.gc_kv_class('gc_cost_codes') = 'adminwrite' then 'OK' else 'PROBLEM' end as result
union all
select 'bank details still admin-written', case when public.gc_kv_class('gc_ach_details') = 'adminwrite' then 'OK' else 'PROBLEM' end
union all
select 'ordinary lists still staff', case when public.gc_kv_class('projects') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'row level security on gc_kv', case when (select relrowsecurity from pg_class where oid = 'public.gc_kv'::regclass) then 'OK' else 'PROBLEM — run docs/security-lockdown.sql' end;
