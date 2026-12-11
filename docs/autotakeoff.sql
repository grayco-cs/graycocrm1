-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — ⚡ AUTO TAKEOFF   (patch AUTOTAKEOFF) — CHECK ONLY, changes nothing.
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run. Every line should say OK.
--
-- The auto takeoff keeps, per job, gc_kv "gc_autotakeoff_<jobId>" (quantities + the INTERNAL material lists + approvals),
-- "gc_autotakeoff3d_<jobId>" (PlanBuilder's 3D model of the job), "gc_autotakeoff_accuracy" (listed vs. bought, per trade) and
-- "gc_assembly_rules" (the company's assembly rules). They fall in public.gc_kv_class's default class 'staff' (docs/security-data.sql):
-- readable / writable by signed-in GrayCo staff only — never by a sub, a customer, the bid site or an anonymous visitor.
-- The sub portal and the customer portal (service key) refuse these keys and strip the internal fields (autotakeoff-core.js).
-- Approvals are signed by netlify/functions/autotakeoff.js; one written any other way does not count (_lib/autotakeoff.js).
-- ═══════════════════════════════════════════════════════════════════════════
select 'auto takeoff record is staff-only' as check,
       case when public.gc_kv_class('gc_autotakeoff_123') = 'staff' then 'OK' else 'PROBLEM' end as result
union all
select 'auto 3D model is staff-only', case when public.gc_kv_class('gc_autotakeoff3d_123') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'accuracy score is staff-only', case when public.gc_kv_class('gc_autotakeoff_accuracy') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'assembly rules are staff-only', case when public.gc_kv_class('gc_assembly_rules') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'ordinary lists still staff', case when public.gc_kv_class('projects') = 'staff' then 'OK' else 'PROBLEM' end;
