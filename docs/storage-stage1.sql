-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — STORAGE, STAGE 1: SAVE ONE RECORD, NOT THE WHOLE LIST   (patch SCOPESTORE)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run.
-- Run AFTER docs/security-data.sql (it uses gc_staff, gc_is_staff, gc_kv_can_read / gc_kv_can_write).
--
-- Adds, and changes nothing that exists:
--   1. gc_kv_list(key)            the ids, versions (_sv) and stamps of one list — small, no record bodies
--   2. gc_kv_patch(key, recs, base) saves only the records that changed: the list row is locked (FOR UPDATE), each record is
--                                 replaced (same id) or added, and gets _sv + 1. If a record changed in the cloud since this
--                                 computer last saw it (base _sv differs, or its stamp is newer), NOTHING is saved and the cloud
--                                 copies come back as "conflicts"; the CRM merges them (its union rule) and sends again.
--                                 A chunked list, the people list and the documents list answer {fallback:true}: the CRM saves
--                                 those the old way (whole list).
--   3. gc_kv_ping                 one tiny row per list (key + updated_at), filled by an AFTER trigger on gc_kv that can never
--                                 block or fail a save. The live feed (realtime) can carry this instead of whole lists.
-- The CRM uses 2 only with the switch gc_kvpatch_on, and 3 only with gc_ping_on (docs/STORAGE.md). With the switches off
-- nothing here is called.
-- UNDO: the block at the very bottom.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. gc_kv_list ---------------------------------------------------------------------------------
create or replace function public.gc_kv_list(p_key text)
returns table (id text, sv bigint, at text)
language sql stable security invoker set search_path = public, pg_temp as $$
  select e->>'id', coalesce((e->>'_sv')::bigint, 0), coalesce(e->>'updatedAt', '')
  from public.gc_kv k, jsonb_array_elements(case when jsonb_typeof(k.value) = 'array' then k.value else '[]'::jsonb end) e
  where k.key = p_key and e ? 'id';
$$;
revoke all on function public.gc_kv_list(text) from public, anon;
grant execute on function public.gc_kv_list(text) to authenticated, service_role;

-- 2. gc_kv_patch --------------------------------------------------------------------------------
--    p_recs: [ {id, ...record} ]      p_base: { "<id>": { "sv": n, "at": "<updatedAt this computer last saw>" } }
--    → { ok, sv: {id: n}, updated_at }  |  { ok:false, conflicts:[{id, rec}] }  |  { ok:false, fallback:true, why }
--    security invoker: the caller's own rules (gc_staff_all, gc_sec2_*, later gc_scope_kv_lock) decide, exactly as a whole-list save.
create or replace function public.gc_kv_patch(p_key text, p_recs jsonb, p_base jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security invoker set search_path = public, pg_temp as $$
declare
  v jsonb; r jsonb; cur jsonb; id text; b jsonb;
  pos jsonb := '{}'::jsonb; conflicts jsonb := '[]'::jsonb; svs jsonb := '{}'::jsonb; nsv bigint; stamp timestamptz := now();
begin
  if p_key is null or jsonb_typeof(p_recs) is distinct from 'array' then
    return jsonb_build_object('ok', false, 'fallback', true, 'why', 'bad request');
  end if;
  if p_key in ('users', 'users_private', 'projectDocs', 'gc_custom_docs', 'gc_unfiled_docs') or p_key like '%\_\_chunk%' or p_key like '%\_\_manifest'
     or exists (select 1 from public.gc_kv where key = p_key || '__manifest' and coalesce((value->>'chunked')::boolean, false)) then
    return jsonb_build_object('ok', false, 'fallback', true, 'why', 'whole-list key');
  end if;
  select value into v from public.gc_kv where key = p_key for update;
  if not found then v := '[]'::jsonb; end if;
  if jsonb_typeof(v) <> 'array' then
    return jsonb_build_object('ok', false, 'fallback', true, 'why', 'not a list');
  end if;
  -- where each id sits now
  select coalesce(jsonb_object_agg(e->>'id', o - 1), '{}'::jsonb) into pos
    from jsonb_array_elements(v) with ordinality t(e, o) where jsonb_typeof(e) = 'object' and e ? 'id';
  -- 1st pass: conflicts (all or nothing)
  for r in select * from jsonb_array_elements(p_recs) loop
    id := r->>'id'; if id is null or id = '' then continue; end if;
    if pos ? id then
      cur := v->((pos->>id)::int); b := coalesce(p_base->id, '{}'::jsonb);
      if coalesce((cur->>'_sv')::bigint, 0) <> coalesce((b->>'sv')::bigint, 0)
         or (coalesce(cur->>'updatedAt', '') <> '' and coalesce(b->>'at', '') <> '' and cur->>'updatedAt' > b->>'at') then
        conflicts := conflicts || jsonb_build_array(jsonb_build_object('id', id, 'rec', cur));
      end if;
    end if;
  end loop;
  if jsonb_array_length(conflicts) > 0 then
    return jsonb_build_object('ok', false, 'conflicts', conflicts);
  end if;
  -- 2nd pass: replace / append, _sv + 1
  for r in select * from jsonb_array_elements(p_recs) loop
    id := r->>'id'; if id is null or id = '' then continue; end if;
    if pos ? id then
      nsv := coalesce((v->((pos->>id)::int)->>'_sv')::bigint, 0) + 1;
      v := jsonb_set(v, array[(pos->>id)], (r - '_sv') || jsonb_build_object('_sv', nsv));
    else
      nsv := 1;
      pos := pos || jsonb_build_object(id, jsonb_array_length(v));
      v := v || jsonb_build_array((r - '_sv') || jsonb_build_object('_sv', nsv));
    end if;
    svs := svs || jsonb_build_object(id, nsv);
  end loop;
  insert into public.gc_kv (key, value, updated_at) values (p_key, v, stamp)
    on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true, 'sv', svs, 'updated_at', stamp);
end $$;
revoke all on function public.gc_kv_patch(text, jsonb, jsonb) from public, anon;
grant execute on function public.gc_kv_patch(text, jsonb, jsonb) to authenticated, service_role;

-- 3. gc_kv_ping ---------------------------------------------------------------------------------
create table if not exists public.gc_kv_ping (
  key        text primary key,
  updated_at timestamptz not null default now()
);
alter table public.gc_kv_ping enable row level security;
drop policy if exists gc_ping_read on public.gc_kv_ping;
create policy gc_ping_read on public.gc_kv_ping for select to authenticated
  using (public.gc_is_staff() and public.gc_kv_can_read(key));
revoke all on public.gc_kv_ping from anon, authenticated;
grant select on public.gc_kv_ping to authenticated;
grant all on public.gc_kv_ping to service_role;

create or replace function public.gc_kv_ping_touch()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    insert into public.gc_kv_ping (key, updated_at) values (new.key, now())
      on conflict (key) do update set updated_at = excluded.updated_at;
  exception when others then
    null;   -- a ping may be lost; a save never is
  end;
  return null;
end $$;
revoke all on function public.gc_kv_ping_touch() from public, anon, authenticated;
drop trigger if exists gc_kv_ping_touch on public.gc_kv;
create trigger gc_kv_ping_touch after insert or update on public.gc_kv
  for each row execute function public.gc_kv_ping_touch();

-- the live feed carries the ping table (only if Supabase's realtime publication exists here)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gc_kv_ping') then
    execute 'alter publication supabase_realtime add table public.gc_kv_ping';
  end if;
end $$;
insert into public.gc_kv_ping (key, updated_at) select key, updated_at from public.gc_kv on conflict (key) do nothing;

-- check list: every line should say OK
select 'gc_kv_patch' as check, case when to_regprocedure('public.gc_kv_patch(text,jsonb,jsonb)') is not null then 'OK' else 'PROBLEM' end as result
union all select 'gc_kv_list', case when to_regprocedure('public.gc_kv_list(text)') is not null then 'OK' else 'PROBLEM' end
union all select 'gc_kv_ping trigger', case when exists (select 1 from pg_trigger where tgname = 'gc_kv_ping_touch') then 'OK' else 'PROBLEM' end
union all select 'gc_kv_ping in the live feed', case when not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then 'OK (no realtime here)'
  when exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'gc_kv_ping') then 'OK' else 'PROBLEM' end;

-- ═══ UNDO (select from here to the end and run) ═══════════════════════════
-- Turn the switches gc_kvpatch_on / gc_ping_on OFF first (docs/STORAGE.md); then:
-- do $$ begin if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'gc_kv_ping') then
--   execute 'alter publication supabase_realtime drop table public.gc_kv_ping'; end if; end $$;
-- drop trigger if exists gc_kv_ping_touch on public.gc_kv;
-- drop function if exists public.gc_kv_ping_touch();
-- drop table if exists public.gc_kv_ping;
-- drop function if exists public.gc_kv_patch(text, jsonb, jsonb);
-- drop function if exists public.gc_kv_list(text);
