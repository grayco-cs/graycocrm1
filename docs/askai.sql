-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — ✨ ASK AI setting   (patch ASKAI)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run.
-- Run it AFTER docs/security-data.sql, docs/team-roles.sql, docs/roles.sql and docs/bidfit.sql.
--
-- ⚙ Admin → Admin settings → ✨ Ask AI keeps which links show (ChatGPT / Claude), their addresses and which roles see the button
-- in ONE gc_kv key, "gc_askai_cfg". Everyone signed in reads it (to show the button); only an Admin may change it: the key gets the
-- class 'adminwrite' (public.gc_kv_class). The CRM page already sends this write only for an admin.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare d text;
begin
  if to_regprocedure('public.gc_kv_class(text)') is null then
    raise exception 'ASKAI: run docs/security-data.sql, docs/team-roles.sql and docs/roles.sql first';
  end if;
  d := pg_get_functiondef('public.gc_kv_class(text)'::regprocedure);
  if position('''gc_askai_cfg''' in d) = 0 then
    d := replace(d, '''gc_roles'', ''gc_bid_fit_profile''', '''gc_roles'', ''gc_bid_fit_profile'', ''gc_askai_cfg''');
    if position('''gc_askai_cfg''' in d) = 0 then
      raise exception 'ASKAI: the adminwrite list was not found — run docs/bidfit.sql first, then this file';
    end if;
    execute d;
  end if;
end $$;
revoke all on function public.gc_kv_class(text) from public;
grant execute on function public.gc_kv_class(text) to anon, authenticated;

-- check list: every line should say OK
select 'ask ai setting is admin-written' as check,
       case when public.gc_kv_class('gc_askai_cfg') = 'adminwrite' then 'OK' else 'PROBLEM' end as result
union all
select 'bid fit profile still admin-written', case when public.gc_kv_class('gc_bid_fit_profile') = 'adminwrite' then 'OK' else 'PROBLEM' end
union all
select 'ordinary lists still staff', case when public.gc_kv_class('projects') = 'staff' then 'OK' else 'PROBLEM' end;
