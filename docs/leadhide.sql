-- ═════════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — LEADHIDE: where a lead came from is for the Owners / Admins and the office only
-- Safe to run any number of times.   Supabase → SQL Editor → New query → paste ALL → Run.
-- Run it AFTER docs/security-data.sql and docs/admin-data.sql (it needs gc_json_of,
-- gc_is_admin and gc_admin_kv).
--
-- Owner (12/10): "I don't really want employees knowing where we are getting these leads
-- from … How can we not show the plan rooms etc. to employees other than admin?"
--
-- The CRM screens, the server functions, the texts, pushes and e-mails already hide the
-- source from everyone who is not an Owner / Admin (branch claude/leadhide). What is left is
-- the stored list itself: gc_kv 'leads' is one record every staff computer reads, so the
-- source fields sit in it. This file does two things, and takes NOTHING away:
--
--   1. gc_admin_kv 'gc_lead_src' — an admins-only copy of every lead's source fields
--      (source, channel, plan room, plan-room links, bid-site names, the e-mail it came from…),
--      kept up to date by a trigger on every save of the leads list. The CRM (admins) reads it;
--      nobody else can.
--   2. A guard: a save of the leads list by someone who is NOT an Owner / Admin can never
--      change or erase a lead's source fields — the stored values are put back. (A PM's screen
--      shows "GrayCo lead"; this makes sure that can never be written back over the real source.)
--
-- NOT done here (on purpose, see the end of the file): taking the source fields OUT of
-- gc_kv 'leads'. The server functions and the CRM's lead sorting still read them from there;
-- that move is a follow-up once they read gc_lead_src.
-- ═════════════════════════════════════════════════════════════════════════════

-- 0. The source fields (one list, used by everything below) -----------------------------
create or replace function public.gc_lead_src_fields()
returns text[] language sql immutable as $$
  select array[
    'source','sources','sourceKind','sourceUrl','sourceUrls','sourceLink','sourceLinks','sourceChannel','sourceChannelBy',
    'sourceWas','sourceSetBy','sourceSetAt','leadSource','leadSourceWhy','leadSourceBy','leadSourceAt','leadSrcMade',
    'leadSrcEvidence','srcEvidence','subSource','origin','createdVia','howHeard','howHeardVia','lsaVia','mkChannel','mkSource',
    'utmSource','utmMedium','utmCampaign','planRoom','planRoomSet','planRoomUrl','planRoomName','planroom','plansLinks',
    'portal','portalName','bidSite','alsoOn','firstSeen','firstSeenVia','seenOn','foundOn','foundVia','watchKeys',
    'rawRef','rawEmailRef','rawEmail','fromEmail','fromName','senderEmail','listingUrl','scanSource','scanUrl',
    'permitSource','planningSource','fetchedFrom','fromBidBoard','bidBoardStatus']
$$;

-- 1. The leads of one saved value (a plain list, or {leads:[…]}) -------------------------
create or replace function public.gc_leads_of(v jsonb)
returns jsonb language sql immutable as $$
  select case when v is null then '[]'::jsonb
              when jsonb_typeof(v) = 'array' then v
              when jsonb_typeof(v) = 'object' and jsonb_typeof(v -> 'leads') = 'array' then v -> 'leads'
              else '[]'::jsonb end
$$;

-- 2. The trigger ------------------------------------------------------------------------
create or replace function public.gc_kv_leads_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c        jsonb;
  actor    text;                 -- server | admin | staff
  is_text  boolean := pg_typeof(new.value) = 'text'::regtype;
  raw_new  jsonb := to_jsonb(new.value);
  was_str  boolean;
  v_new    jsonb;
  v_old    jsonb;
  old_l    jsonb := '{}'::jsonb; -- id → old lead
  src      jsonb;                -- gc_admin_kv 'gc_lead_src'
  src0     jsonb;
  fl       text[] := public.gc_lead_src_fields();
  out_arr  jsonb := '[]'::jsonb;
  rec      jsonb;
  o        jsonb;
  p        jsonb;
  id       text;
  changed  boolean := false;
  is_office boolean := false;
begin
  begin c := nullif(current_setting('request.jwt.claims', true), '')::jsonb; exception when others then c := null; end;
  if c is null or coalesce(c ->> 'role', '') not in ('anon', 'authenticated') then actor := 'server';
  elsif public.gc_is_admin() then actor := 'admin';
  else
    actor := 'staff';
    -- owner 12/10 (2): the office (office role / Office Admin) sees and keeps the sources too.
    -- gc_is_office_full() comes from docs/office-full-access.sql; without it, the office counts as staff.
    begin execute 'select public.gc_is_office_full()' into is_office; exception when others then is_office := false; end;
    if coalesce(is_office, false) then actor := 'admin'; end if;
  end if;

  was_str := (not is_text) and raw_new is not null and jsonb_typeof(raw_new) = 'string';
  v_new := public.gc_json_of(raw_new);
  if v_new is null then return new; end if;

  if tg_op = 'UPDATE' then
    v_old := public.gc_json_of(to_jsonb(old.value));
    select coalesce(jsonb_object_agg(e ->> 'id', e), '{}'::jsonb) into old_l
      from jsonb_array_elements(public.gc_leads_of(v_old)) as x(e)
     where jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') <> '';
  end if;

  select public.gc_json_of(to_jsonb(k.value)) into src from public.gc_admin_kv k where k.key = 'gc_lead_src';
  if src is null or jsonb_typeof(src) <> 'object' then src := '{}'::jsonb; end if;
  src0 := src;

  for rec in select e from jsonb_array_elements(public.gc_leads_of(v_new)) as x(e) loop
    if jsonb_typeof(rec) <> 'object' or coalesce(rec ->> 'id', '') = '' then out_arr := out_arr || jsonb_build_array(rec); continue; end if;
    id := rec ->> 'id';
    o := old_l -> id;
    if actor = 'staff' and o is not null then
      -- not an Owner / Admin: the source fields stay exactly as they were stored
      rec := (rec - fl) || (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(o) f where f.key = any (fl));
      changed := true;
    end if;
    -- the admins-only copy (fields missing from this save keep their last value)
    p := (select coalesce(jsonb_object_agg(f.key, f.value), '{}'::jsonb) from jsonb_each(rec) f where f.key = any (fl));
    if p <> '{}'::jsonb then
      src := jsonb_set(src, array[id], coalesce(src -> id, '{}'::jsonb) || p, true);
    end if;
    out_arr := out_arr || jsonb_build_array(rec);
  end loop;

  if changed then
    if jsonb_typeof(v_new) = 'object' then v_new := jsonb_set(v_new, '{leads}', out_arr); else v_new := out_arr; end if;
    if is_text then new.value := v_new::text;
    elsif was_str then new.value := to_jsonb(v_new::text);
    else new.value := v_new; end if;
  end if;

  if src is distinct from src0 then
    insert into public.gc_admin_kv (key, value, updated_at) values ('gc_lead_src', src, now())
    on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
  end if;
  return new;
exception when others then
  -- never block a save of the leads list because of this guard
  raise warning 'gc_kv_leads_guard: %', sqlerrm;
  return new;
end $$;
revoke all on function public.gc_kv_leads_guard() from public, anon, authenticated;

drop trigger if exists gc_kv_leads_guard on public.gc_kv;
create trigger gc_kv_leads_guard before insert or update on public.gc_kv
  for each row when (new.key = 'leads' or new.key like 'leads\_\_chunk%') execute function public.gc_kv_leads_guard();

-- 3. Fill the admins-only copy now (touches gc_kv 'leads' as the server: nothing changes in it) --
update public.gc_kv set value = value where key = 'leads' or key like 'leads\_\_chunk%';

-- 4. Check list --------------------------------------------------------------------------
select 'leads guard (trigger)' as "check",
       case when exists (select 1 from pg_trigger where tgname = 'gc_kv_leads_guard' and tgrelid = 'public.gc_kv'::regclass and not tgisinternal)
            then 'OK' else 'MISSING' end as result
union all
select 'admins-only source copy (gc_admin_kv gc_lead_src)',
       case when exists (select 1 from public.gc_admin_kv where key = 'gc_lead_src') then 'OK' else 'MISSING (no leads yet?)' end
union all
select 'the public (anon) key cannot read gc_kv leads',
       case when has_table_privilege('anon', 'public.gc_kv', 'select')
                 and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'gc_kv' and 'anon' = any (roles) and cmd in ('SELECT', 'ALL'))
            then 'CHECK — the anon key may read gc_kv: run docs/security-data.sql'
            else 'OK' end;

-- ─────────────────────────────────────────────────────────────────────────────
-- Follow-up (not in this file): when every server function and the admin CRM read the
-- source from gc_admin_kv 'gc_lead_src', the guard can also take the fields OUT of gc_kv
-- 'leads' (replace step 2's "stay exactly as they were" with "rec - fl" for every actor).
--
-- UNDO (takes everything above away; gc_kv is untouched):
-- drop trigger if exists gc_kv_leads_guard on public.gc_kv;
-- drop function if exists public.gc_kv_leads_guard();
-- delete from public.gc_admin_kv where key = 'gc_lead_src';
-- ─────────────────────────────────────────────────────────────────────────────
