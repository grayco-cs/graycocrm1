-- docs/jobarchive.sql — patch JOBARCHIVE: the private bucket for "Restore from ZIP → pull from Google Drive" (a 10-minute private
-- copy of the job ZIP, deleted the next day). The archive itself goes to Google Drive; the Drive sign-in is sealed in the existing
-- server-only table gc_lead_inbox_kv (docs/lead-inbox.sql).
-- Safe to run twice. Only the server (service key) reads / writes it; staff and the public get nothing here
-- (no storage policy is created for crm-archive, and Row Level Security on storage.objects stays on).
-- The archive's state lives in the existing gc_kv table (keys gc_jobarchive and gc_jobarchive__<job id>).
insert into storage.buckets (id, name, public, file_size_limit)
values ('crm-archive', 'crm-archive', false, 52428800)
on conflict (id) do update set public = false;

alter table storage.objects enable row level security;

-- make sure no earlier policy opened this bucket to signed-in users or the public
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and (coalesce(qual, '') ilike '%crm-archive%' or coalesce(with_check, '') ilike '%crm-archive%') loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

select 'OK bucket crm-archive exists' as check, count(*) = 1 as ok from storage.buckets where id = 'crm-archive';
select 'OK bucket crm-archive is private' as check, bool_and(not public) as ok from storage.buckets where id = 'crm-archive';
select 'OK no policy opens crm-archive' as check, count(*) = 0 as ok from pg_policies where schemaname = 'storage' and tablename = 'objects' and (coalesce(qual, '') ilike '%crm-archive%' or coalesce(with_check, '') ilike '%crm-archive%');
