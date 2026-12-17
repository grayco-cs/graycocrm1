-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — STORAGE PROBE (patch SCOPESTORE).  READ-ONLY: changes nothing.
-- Supabase → SQL Editor → New query → paste ALL → Run. Copy the result grid into the chat / the setup list.
-- It answers: how big is each list, how often does it change, is the live feed (realtime) carrying whole lists,
-- which rules and triggers are on gc_kv today, and how many staff of each kind would be "scoped" (counts only, no names).
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. the 40 biggest gc_kv rows (a "chunked" list shows as its pieces)
select key,
       pg_size_pretty(pg_column_size(value)::bigint)            as stored_size,
       octet_length(value::text)                               as json_bytes,
       case when jsonb_typeof(value) = 'array' then jsonb_array_length(value) end as records,
       updated_at
from public.gc_kv
order by octet_length(value::text) desc
limit 40;

-- 2. totals
select count(*) as rows, pg_size_pretty(sum(octet_length(value::text))::bigint) as all_json,
       pg_size_pretty(pg_total_relation_size('public.gc_kv')) as table_on_disk
from public.gc_kv;

-- 3. lists changed in the last hour / day (what every computer downloads again after each change)
select key, octet_length(value::text) as json_bytes, updated_at
from public.gc_kv where updated_at > now() - interval '1 day'
order by updated_at desc limit 60;

-- 4. the live feed: tables in the realtime publication
select pubname, schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename;

-- 5. rules (policies) and triggers on gc_kv
select policyname, permissive, cmd from pg_policies where schemaname = 'public' and tablename = 'gc_kv' order by policyname;
select tgname, pg_get_triggerdef(t.oid) as def from pg_trigger t where tgrelid = 'public.gc_kv'::regclass and not tgisinternal;

-- 6. staff by kind (counts only). Scoped = profile estimator / pm / apm / super / field / insurance and not an admin.
select coalesce(profile, '(none)') as profile, role, active, count(*) as people
from public.gc_staff group by 1, 2, 3 order by 1, 2, 3;

-- 7. the storage tables of SCOPESTORE, if any step has been run already
select c.relname as table_name, pg_size_pretty(pg_total_relation_size(c.oid)) as on_disk,
       (select reltuples::bigint from pg_class where oid = c.oid) as approx_rows
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('gc_kv_ping', 'gc_rec', 'gc_rec_kinds', 'gc_people', 'gc_rec_alarm', 'gc_rec_shadow_report')
order by 1;
