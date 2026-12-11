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
-- Round 2 keys, all class 'staff' too (no new class, no new policy — the default already covers them):
--   gc_model_marks_<jobId>                 ✏️ 3D markups (notes, drawings, objects, repairs) — archived on delete, never purged
--   gc_model_marks_<jobId>__photo_<id>     a repair photo (the mark keeps only the "mkp:<id>" ref)
--   gc_model_library                       📚 saved objects, shared by the staff
--   gc_autotakeoff_queue                   plan sets waiting for the background reader
--   gc_pb_gaps · gc_pb_catalog_promoted    "Missing from PlanBuilder" list + the types promoted from it
--   gc_autotakeoff_sandbox_<id>            each person's "Test plans" sandbox (never a project, never on a portal)
-- The sub's 3D page (bids.grayco-cs.com/model3d.html) reads none of these: subportal.js 'shared-model3d' sends an allow-listed copy.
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
select '3D markups are staff-only', case when public.gc_kv_class('gc_model_marks_123') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'repair photos are staff-only', case when public.gc_kv_class('gc_model_marks_123__photo_p20261211abc') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'model library is staff-only', case when public.gc_kv_class('gc_model_library') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'reading queue is staff-only', case when public.gc_kv_class('gc_autotakeoff_queue') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'missing-from-PlanBuilder list is staff-only', case when public.gc_kv_class('gc_pb_gaps') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'promoted types are staff-only', case when public.gc_kv_class('gc_pb_catalog_promoted') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'test-plans sandbox is staff-only', case when public.gc_kv_class('gc_autotakeoff_sandbox_abc') = 'staff' then 'OK' else 'PROBLEM' end
union all
select 'ordinary lists still staff', case when public.gc_kv_class('projects') = 'staff' then 'OK' else 'PROBLEM' end;
