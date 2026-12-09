-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — COMPANY SETTINGS: admins only   (patch COACCESS)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run. Every line at the end says OK.
-- Run it AFTER docs/security-data.sql (it needs gc_is_admin). If you run docs/security-lockdown.sql again later, run THIS
-- file again after it.
--
-- Owner (12/9): "only emplyees with access can see theres other comapnies on this button and cant edit company settings".
--   The companies' names, EINs, licenses, logos and marketing switches live in gc_kv key 'gc_companies'. The CRM shows
--   "⚙ Company settings" to admins only and refuses the save for anyone else; this makes the DATABASE refuse it too:
--   writing (insert / update / delete) gc_companies needs an admin (gc_staff role 'admin' — the Owners and Executives).
--   Reading stays as it is (every paper, invoice and the portal print the company's name and license).
--   The server (service role: portal, lobby, job-auto) is not affected.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════

do $$
begin
  if to_regprocedure('public.gc_is_admin()') is null then
    raise exception 'Run docs/security-data.sql first (this file needs gc_is_admin).';
  end if;
end $$;

-- true for every key but the company settings; for those, only an admin
create or replace function public.gc_co_kv_write_ok(k text)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if k is null or regexp_replace(k, '__(chunk[0-9]+|manifest)$', '') <> 'gc_companies' then return true; end if;
  return coalesce(public.gc_is_admin(), false);
end $$;
revoke all on function public.gc_co_kv_write_ok(text) from public;
grant execute on function public.gc_co_kv_write_ok(text) to anon, authenticated;

-- RESTRICTIVE: they narrow the rules already there, never widen them
drop policy if exists gc_co_settings_insert on public.gc_kv;
create policy gc_co_settings_insert on public.gc_kv as restrictive for insert to public with check (public.gc_co_kv_write_ok(key));
drop policy if exists gc_co_settings_update on public.gc_kv;
create policy gc_co_settings_update on public.gc_kv as restrictive for update to public using (public.gc_co_kv_write_ok(key)) with check (public.gc_co_kv_write_ok(key));
drop policy if exists gc_co_settings_delete on public.gc_kv;
create policy gc_co_settings_delete on public.gc_kv as restrictive for delete to public using (public.gc_co_kv_write_ok(key));

-- checks ----------------------------------------------------------------------------------------------------------
select 'company settings write rule (insert)', case when exists (select 1 from pg_policies where tablename = 'gc_kv' and policyname = 'gc_co_settings_insert') then 'OK' else 'PROBLEM' end
union all
select 'company settings write rule (update)', case when exists (select 1 from pg_policies where tablename = 'gc_kv' and policyname = 'gc_co_settings_update') then 'OK' else 'PROBLEM' end
union all
select 'company settings write rule (delete)', case when exists (select 1 from pg_policies where tablename = 'gc_kv' and policyname = 'gc_co_settings_delete') then 'OK' else 'PROBLEM' end
union all
select 'other keys unaffected', case when public.gc_co_kv_write_ok('projects') then 'OK' else 'PROBLEM' end;
