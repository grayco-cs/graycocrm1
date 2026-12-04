-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — DIRECT DEPOSIT (BANK) INFO, SERVER-ONLY   (patch ADPPAY)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run. Every line at the end says OK.
--
-- What it does: makes the table public.gc_payroll_bank, where each employee's direct deposit info is kept for the ADP
-- hand-off. Row Level Security is ON and there are NO rules, so NO browser can read, write or delete it — not even an
-- admin's, and never with the public anon key. Only the Netlify function netlify/functions/adp.js gets in, with the
-- service key, and it:
--   • encrypts the routing and account numbers (AES-256-GCM, key = the Netlify variable PAYROLL_ENC_KEY) before saving;
--   • lets payroll (admins / owners, and staff with gc_staff.payroll = true) see them MASKED (••••1234) and save them;
--   • shows the full numbers (reveal / the ADP export) to admins and owners only, and logs every one (last 4 only).
-- Until this file has run (and PAYROLL_ENC_KEY is set), the CRM says "the server isn't set up for bank info yet" and
-- saves nothing. Nothing in the CRM deletes from this table: old versions are kept, still encrypted.
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════

create table if not exists public.gc_payroll_bank (
  key        text primary key check (length(key) between 1 and 200),
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.gc_payroll_bank enable row level security;
alter table public.gc_payroll_bank force row level security;
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'gc_payroll_bank' loop
    execute format('drop policy if exists %I on public.gc_payroll_bank', r.policyname);
  end loop;
end $$;
revoke all on table public.gc_payroll_bank from public, anon, authenticated;
grant all on table public.gc_payroll_bank to service_role;

select 'gc_payroll_bank exists' as check, case when to_regclass('public.gc_payroll_bank') is not null then 'OK' else 'PROBLEM' end as result
union all
select 'row level security is on', case when (select relrowsecurity from pg_class where oid = 'public.gc_payroll_bank'::regclass) then 'OK' else 'PROBLEM' end
union all
select 'no browser rules', case when not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'gc_payroll_bank') then 'OK' else 'PROBLEM' end
union all
select 'the anon key cannot read it', case when not has_table_privilege('anon', 'public.gc_payroll_bank', 'select') then 'OK' else 'PROBLEM' end
union all
select 'signed-in browsers cannot read it', case when not has_table_privilege('authenticated', 'public.gc_payroll_bank', 'select') then 'OK' else 'PROBLEM' end;
