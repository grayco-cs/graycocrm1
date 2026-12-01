-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — BIG PLAN SETS (patch BIGPLANS; run ONCE after docs/storage-setup.sql; safe to run again)
-- Supabase → SQL Editor → New query → paste ALL of this → Run.
--
-- What it does:
--   • creates the PRIVATE bucket "crm-plans" for big plan sets (400-page PDFs, drawings, 3D models): up to 5 GB a file.
--     The CRM uploads them in 6 MB pieces that resume after a dropped connection (Supabase's resumable upload).
--   • signed-in GrayCo staff (public.gc_is_staff()) may READ these files and ADD new ones under jobs/<job>/… — nobody
--     else, never the public key.
--   • NOBODY can change or delete a plan set through the app: only the CRM's server (netlify/functions/bigplans.js with the
--     service key) removes one, and only after a verified copy is in Google Drive / was saved and checked, or 30 days after
--     the job was marked Lost. Every removal is logged (gc_kv gc_bigplans_log).
--
-- ALSO NEEDED (an owner step in the dashboard — SQL cannot change it):
--   Supabase dashboard → Project Settings → Storage (or Storage → Settings) → "Upload file size limit" → 5 GB → Save.
--   The project's limit is the ceiling for every bucket: until it is raised the CRM says "the file store refused a file this
--   big" and shows these steps. (The Free plan stops at 50 MB; the Pro plan allows up to 500 GB.)
-- ═══════════════════════════════════════════════════════════════════════════

do $$
begin
  if to_regprocedure('public.gc_is_staff()') is null then
    raise exception 'Run docs/security-prepare.sql first (it creates public.gc_is_staff()).';
  end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crm-plans', 'crm-plans', false, 5368709120, array[   -- 5 GB per file
  'application/pdf', 'application/zip', 'application/x-zip-compressed', 'application/octet-stream',
  'image/tiff', 'image/vnd.dwg', 'image/vnd.dxf', 'application/acad', 'application/dxf', 'model/vnd.dwf',
  'model/gltf-binary', 'model/gltf+json', 'model/obj', 'application/x-step', 'model/ifc', 'application/x-ifc'
])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists gc_plans_read on storage.objects;
create policy gc_plans_read on storage.objects for select to authenticated
  using (bucket_id = 'crm-plans' and public.gc_is_staff());

drop policy if exists gc_plans_add on storage.objects;
create policy gc_plans_add on storage.objects for insert to authenticated
  with check (bucket_id = 'crm-plans' and public.gc_is_staff() and name like 'jobs/%');

drop policy if exists gc_plans_update on storage.objects;
drop policy if exists gc_plans_delete on storage.objects;

-- VERIFY — every line must say OK
select 'bucket crm-plans (private, 5 GB a file)' as check_name,
       coalesce((select case when public then 'PROBLEM: it is public' when coalesce(file_size_limit, 0) < 5368709120 then 'PROBLEM: limit is ' || coalesce((file_size_limit / 1048576)::text || ' MB', 'none') else 'OK' end
                 from storage.buckets where id = 'crm-plans'), 'PROBLEM: missing') as result
union all
select 'staff may read and add plan sets',
       case when count(*) filter (where policyname = 'gc_plans_read') = 1 and count(*) filter (where policyname = 'gc_plans_add') = 1 then 'OK' else 'PROBLEM: rules missing' end
from pg_policies where schemaname = 'storage' and tablename = 'objects'
union all
select 'nobody may change or delete plan sets through the app',
       coalesce('PROBLEM: ' || string_agg(policyname || ' (' || cmd || ')', ', '), 'OK')
from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd in ('UPDATE', 'DELETE', 'ALL')
  and (coalesce(qual, '') || coalesce(with_check, '')) like '%crm-plans%';
