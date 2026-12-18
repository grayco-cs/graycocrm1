-- docs/pascal3d.sql — patch PASCAL3D: the private file store for the "🧊 3D model" editor (crm.grayco-cs.com/pascal3d/).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- WHAT IT DOES
--   • creates the PRIVATE bucket "crm-3d": one folder per lead / job (jobs/<id>/current.json = the model as last saved,
--     jobs/<id>/v/… = the last 10 replaced copies). Each file up to 20 MB.
--   • only the server (netlify/functions/pascal3d.js, with the service key) reads and writes it. It checks the staff
--     sign-in and the role (PM, APM, estimator / "Can estimate", office, admin) first. Customers, subs and the public get
--     nothing: no storage policy is created for crm-3d, and Row Level Security on storage.objects stays on.
--   • Safe to run twice. It changes no table and no other bucket.
--
-- OWNER STEPS (once)
--   1. Supabase → your GrayCo project → SQL Editor → New query.
--   2. Paste this whole file and press Run.
--   3. The last three lines must each say ok = true.
--   4. Nothing else to set: the Netlify site already has SUPABASE_SERVICE_KEY (other CRM functions use it).
--   Until this has run, the 3D page opens but says "Not saved yet — trying again" instead of "All saved".
--
-- UNDO (deletes every saved 3D model — only if you want the feature's files gone):
--   delete from storage.objects where bucket_id = 'crm-3d';
--   delete from storage.buckets where id = 'crm-3d';
--   (Supabase may refuse direct deletes from storage tables; then empty and delete the bucket in Storage → crm-3d → … → Delete.)
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crm-3d', 'crm-3d', false, 52428800, array['application/json','application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['application/json','application/pdf','image/png','image/jpeg','image/webp'];

alter table storage.objects enable row level security;

-- make sure no earlier policy opened this bucket to signed-in users or the public
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and (coalesce(qual, '') ilike '%crm-3d%' or coalesce(with_check, '') ilike '%crm-3d%') loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

select 'OK bucket crm-3d exists' as check, count(*) = 1 as ok from storage.buckets where id = 'crm-3d';
select 'OK bucket crm-3d takes plan PDFs and pictures (patch P3DLAYERS)' as check, bool_and(allowed_mime_types @> array['application/pdf','image/png','image/jpeg','image/webp'] and file_size_limit >= 52428800) as ok from storage.buckets where id = 'crm-3d';
select 'OK bucket crm-3d is private' as check, bool_and(not public) as ok from storage.buckets where id = 'crm-3d';
select 'OK no policy opens crm-3d' as check, count(*) = 0 as ok from pg_policies where schemaname = 'storage' and tablename = 'objects' and (coalesce(qual, '') ilike '%crm-3d%' or coalesce(with_check, '') ilike '%crm-3d%');
