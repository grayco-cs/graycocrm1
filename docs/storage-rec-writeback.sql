-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — STORAGE, STAGE 2c: RECORDS SAVED IN gc_rec ARE COPIED BACK INTO THE OLD LISTS   (patch SCOPESTORE)
-- Safe to run any number of times. Run AFTER docs/storage-rec.sql, BEFORE turning on the switch gc_rec_write.
--
-- With gc_rec_write on, a computer saves a changed record with gc_rec_put (one record, not the whole list). So that old builds
-- (a phone that has not updated yet) and the ~212 server functions that read gc_kv keep seeing every change, this trigger patches
-- the record into its gc_kv list in place (same id replaced, a new one added) — in the same transaction as the save.
--   · loop guard: the patch sets gc.from_rec = '1', so the copier (gc_rec_from_kv) does not copy it back again; and the copier
--     sets gc.from_kv = '1', so a copy never comes back here.
--   · a chunked list (schedule / documents when they are big): the record is patched inside the chunk that holds it (a new one
--     goes into the last chunk); the manifest gets a new "gen" and loses its per-chunk fingerprints (the CRM then reads the
--     chunks without that check, exactly as for a manifest written before patch PJX).
--   · only real changes (new record, changed content, revived) are copied; a job's children being re-stamped (people) are not.
--   · it never fails the save: an error becomes a gc_rec_alarm row and the shadow report shows the difference.
-- UNDO: the block at the bottom (then gc_rec_write must be OFF: records saved after that would reach gc_kv only through the
-- whole-list saves again).
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.gc_rec_writeback()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare src text; v jsonb; idx int; man jsonb; n int; i int; ck text; hit boolean := false;
begin
  if coalesce(current_setting('gc.from_kv', true), '') = '1' then return null; end if;     -- came from a gc_kv save
  if tg_op = 'UPDATE' and new.hash = old.hash and new.deleted = old.deleted then return null; end if;   -- people re-stamp only
  if new.deleted then return null; end if;                                                -- a flag, never removed from a list
  select src_key into src from public.gc_rec_kinds where kind = new.kind;
  if src is null then return null; end if;                                                -- derived kinds (leadq, mkt*)
  begin
    perform set_config('gc.from_rec', '1', true);
    select value into man from public.gc_kv where key = src || '__manifest' for update;
    if man is not null and coalesce((man->>'chunked')::boolean, false) then
      n := coalesce((man->>'count')::int, 0);
      for i in 0 .. n - 1 loop
        ck := src || '__chunk' || i;
        select value into v from public.gc_kv where key = ck for update;
        v := public.gc_rec_as_list(v);
        select o - 1 into idx from jsonb_array_elements(v) with ordinality t(e, o) where jsonb_typeof(e) = 'object' and e->>'id' = new.id limit 1;
        if idx is not null then
          update public.gc_kv set value = jsonb_set(v, array[idx::text], new.data), updated_at = now() where key = ck;
          hit := true; exit;
        end if;
      end loop;
      if not hit and n > 0 then
        ck := src || '__chunk' || (n - 1);
        select value into v from public.gc_kv where key = ck for update;
        update public.gc_kv set value = public.gc_rec_as_list(v) || jsonb_build_array(new.data), updated_at = now() where key = ck;
      end if;
      update public.gc_kv set value = (man - 'sig') || jsonb_build_object('gen', 'rec' || new.rev, 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), updated_at = now()
        where key = src || '__manifest';
    else
      select value into v from public.gc_kv where key = src for update;
      if v is not null and jsonb_typeof(v) not in ('array') then
        insert into public.gc_rec_alarm (key, kind, why, detail) values (src, new.kind, 'write-back: list is not a plain array', jsonb_build_object('id', new.id));
      else
        v := coalesce(v, '[]'::jsonb);
        select o - 1 into idx from jsonb_array_elements(v) with ordinality t(e, o) where jsonb_typeof(e) = 'object' and e->>'id' = new.id limit 1;
        if idx is not null then v := jsonb_set(v, array[idx::text], new.data); else v := v || jsonb_build_array(new.data); end if;
        insert into public.gc_kv (key, value, updated_at) values (src, v, now())
          on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
      end if;
    end if;
    perform set_config('gc.from_rec', '', true);
  exception when others then
    perform set_config('gc.from_rec', '', true);
    begin
      insert into public.gc_rec_alarm (key, kind, why, detail) values (src, new.kind, 'write-back failed', jsonb_build_object('id', new.id, 'error', sqlerrm));
    exception when others then null;
    end;
  end;
  return null;
end $$;
revoke all on function public.gc_rec_writeback() from public, anon, authenticated;
drop trigger if exists gc_rec_writeback on public.gc_rec;
create trigger gc_rec_writeback after insert or update on public.gc_rec
  for each row execute function public.gc_rec_writeback();

select 'gc_rec write-back' as check, case when exists (select 1 from pg_trigger where tgname = 'gc_rec_writeback') then 'OK' else 'PROBLEM' end as result;

-- ═══ UNDO (select from here to the end and run) ═══════════════════════════
-- Turn the switch gc_rec_write OFF first (docs/STORAGE.md). Then:
-- drop trigger if exists gc_rec_writeback on public.gc_rec;
-- drop function if exists public.gc_rec_writeback();
