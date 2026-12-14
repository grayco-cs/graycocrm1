-- patch BIGUPLOAD (owner 12/14: "make big plan upload, no limit") — FOR THE OWNER TO RUN in Supabase → SQL Editor (safe to run twice).
-- Plans, specs and addenda of any size now go from the browser straight into Supabase Storage in 6 MB pieces (resumable).
-- Two limits decide the biggest file; code cannot change either:
--   1. the PROJECT limit: Supabase dashboard → Project Settings → Storage → "Upload file size limit" → e.g. 5 GB → Save
--      (Free plan: 50 MB at most. Pro plan: up to 500 GB.)
--   2. each BUCKET's own limit — this file takes it off the two buckets plans go into (null = the project limit applies):
--        subportal-files  the bid site's files (plans, specs, addenda on bid jobs)
--        crm-files        the CRM's files (job documents, lead files, 📢 Put on bid portal)
-- Both buckets stay PRIVATE. Subs' own uploads stay capped at 50 MB by the server (netlify/functions/subportal.js 'upload');
-- only GrayCo staff get the big uploader (netlify/functions/bigupload.js checks the staff list).
-- Note: docs/subsec.sql's check line "bucket subportal-files is private, 50 MB a file" will say PROBLEM after this — expected.

update storage.buckets set file_size_limit = null, public = false where id in ('subportal-files', 'crm-files');

-- VERIFY — every line must say OK
select 'bucket subportal-files: private, no own size limit' as check_name,
       coalesce((select case when public then 'PROBLEM: it is public'
                             when file_size_limit is not null then 'PROBLEM: limit is ' || (file_size_limit / 1048576)::text || ' MB'
                             else 'OK' end
                 from storage.buckets where id = 'subportal-files'), 'PROBLEM: missing (run docs/subportal-setup.sql)') as result
union all
select 'bucket crm-files: private, no own size limit',
       coalesce((select case when public then 'PROBLEM: it is public'
                             when file_size_limit is not null then 'PROBLEM: limit is ' || (file_size_limit / 1048576)::text || ' MB'
                             else 'OK' end
                 from storage.buckets where id = 'crm-files'), 'PROBLEM: missing (run docs/storage-setup.sql)')
union all
select 'now set the PROJECT limit by hand: Project Settings → Storage → Upload file size limit', 'OK';
