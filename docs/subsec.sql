-- patch SUBSEC (12/10) — bid site file store hardening. FOR THE OWNER TO RUN in Supabase → SQL editor (once; safe to re-run).
-- Nothing in the app needs this to work; it is a second lock behind the server checks
-- (netlify/functions/subportal.js 'upload': 50 MB cap + blocked web-page/script/program types, patch SUBSEC).
--
-- 1. The bid site's bucket stays PRIVATE (files open only through short signed links, 1 hour since patch SUBSEC)
--    and Supabase itself refuses a file over 50 MB.
--    No MIME allow-list here on purpose: subs upload plans/papers in many types (PDF, images, DWG, Office, ZIP);
--    the server refuses the dangerous ones (HTML, SVG, JS, PHP, EXE, …).
update storage.buckets
   set public = false,
       file_size_limit = 52428800          -- 50 MB
 where id = 'subportal-files';

-- 2. No browser key reads or writes that bucket directly: everything goes through the server (service key).
--    Drop any old wide rule on it (names used by earlier set-ups; harmless when missing).
drop policy if exists "subportal-files public read" on storage.objects;
drop policy if exists "subportal-files anon read"   on storage.objects;
drop policy if exists "subportal-files auth write"  on storage.objects;

-- VERIFY — every line must say OK
select 'bucket subportal-files is private, 50 MB a file' as check_name,
       coalesce((select case when public then 'PROBLEM: it is public'
                             when coalesce(file_size_limit, 0) = 0 or file_size_limit > 52428800 then 'PROBLEM: limit is ' || coalesce((file_size_limit / 1048576)::text || ' MB', 'none')
                             else 'OK' end
                 from storage.buckets where id = 'subportal-files'), 'PROBLEM: missing') as result
union all
select 'no rule lets anon/authenticated browsers touch subportal-files',
       case when count(*) = 0 then 'OK' else 'PROBLEM: ' || string_agg(policyname, ', ') end
  from pg_policies
 where schemaname = 'storage' and tablename = 'objects'
   and (coalesce(qual, '') ilike '%subportal-files%' or coalesce(with_check, '') ilike '%subportal-files%');
