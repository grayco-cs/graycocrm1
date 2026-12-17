-- ═══════════════════════════════════════════════════════════════════════════
-- GrayCo CRM — STORAGE, STAGE 2a: ONE ROW PER RECORD, IN THE SHADOW   (patch SCOPESTORE)
-- Safe to run any number of times. Supabase → SQL Editor → New query → paste ALL → Run.
-- Run AFTER docs/security-data.sql, docs/marketing-role.sql (if used) and docs/storage-stage1.sql.
--
-- What it does (nothing the CRM uses today changes; gc_kv stays the real copy):
--   gc_rec            one row per job / lead / schedule item / document / estimate / invoice / change order / expense,
--                     with who[] = the e-mails of the people on it (pm, apm, estimator, assignedTo, super, author, coAssignees;
--                     a schedule item / document / estimate / invoice / change order / expense also gets its job's people,
--                     an estimate on a lead gets the lead's people), rev = a company-wide change counter (the CRM asks
--                     "what changed after rev N" instead of downloading whole lists), cls = the gc_kv class of its list.
--                     archived = archived / deleted in the record, or CLOSED (closedAt) more than 90 days ago ("cold": the
--                     CRM loads those only when someone asks). gc_rec_cold_sweep() re-checks the 90 days (nightly).
--                     Derived kinds (only the fields their screen needs, never written by people):
--                       leadq    the 🙋 Unclaimed leads card of an open, unassigned HOMEOWNER lead (never a commercial bid)
--                       mktlead  a Google LSA lead for the Marketing Manager (money fields removed)
--                       mktjob   every job (active, finished, closed) for the Marketing Manager (money fields — contract,
--                                invoices, payments, pay — and customer phone / e-mail removed)
--                       mktdoc   every photo on those jobs (the photo record, nothing else)
--   gc_rec_kinds      which list each kind comes from and how a child finds its parent
--   gc_people         name / e-mail → e-mail, from the people list ("users") and gc_staff
--   gc_rec_alarm      what the copier refused (a list that suddenly lost many records is NOT copied as deletes)
--   gc_rec_shadow_report  the nightly / on-demand comparison of gc_rec with gc_kv (gc_rec_shadow_check())
--   gc_rec_from_kv    an AFTER trigger on gc_kv: every save of a list is copied into gc_rec. It never blocks or fails a save
--                     (any error becomes an alarm row), never removes a row (a record gone from a list is flagged
--                     deleted = true), and refuses mass-deletes over max(20, 10 %) of a kind (an alarm instead).
--   gc_rec_put / gc_rec_put_many   save records with base_rev (a conflict comes back instead of overwriting)
--   gc_rec_find       duplicate / caller check for people who only hold their own records: answers exists / whose / id only.
--   Rules (RLS): every staff member reads every gc_rec row of a class they may read (the same as gc_kv today); the marketing
--   kinds (LSA leads, all jobs, all photos — no money) only admins and the Marketing Manager; writes only through the rules below; NO DELETE for anyone (archive, never
--   delete). The per-person scope is docs/storage-rec-scope.sql.
-- UNDO: the block at the very bottom.
-- ═══════════════════════════════════════════════════════════════════════════

-- 0. tables -------------------------------------------------------------------------------------
create sequence if not exists public.gc_rec_rev;
create table if not exists public.gc_rec (
  kind       text not null,
  id         text not null,
  data       jsonb not null,
  hash       text,
  rev        bigint not null default 0,
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  deleted    boolean not null default false,
  archived   boolean not null default false,
  pid        text not null default '',
  who        text[] not null default '{}',
  cls        text not null default 'staff',
  primary key (kind, id)
);
create index if not exists gc_rec_rev_i on public.gc_rec (rev);
create index if not exists gc_rec_pid_i on public.gc_rec (pid) where pid <> '';
create index if not exists gc_rec_who_i on public.gc_rec using gin (who);
-- ck: which customer a job / lead names ('id:<customer id>', 'n:<lower-case name>'), and a customer's own keys — a customer
-- belongs to the people of every job / lead that names it (scopestore-core.js custKeys has the same rule)
alter table public.gc_rec add column if not exists ck text[] not null default '{}';
create index if not exists gc_rec_ck_i on public.gc_rec using gin (ck);
-- created_by: who first saved the record (the signed-in person; for a copy of a whole list, whoever saved the list). A customer
-- nobody's job or lead names yet belongs to the person who typed it in, so it stays on their device.
alter table public.gc_rec add column if not exists created_by text not null default '';

create table if not exists public.gc_rec_kinds (
  kind        text primary key,
  src_key     text unique,                 -- the gc_kv list it comes from (null: derived)
  parents     text[] not null default '{}',-- 'field:kind' tried in order
  ord         int not null default 0,
  enabled     boolean not null default true
);
-- shared: a company directory (customers, subs, vendors) — every staff member reads it whole, as today
alter table public.gc_rec_kinds add column if not exists shared boolean not null default false;
insert into public.gc_rec_kinds (kind, src_key, parents, ord) values
  ('job',   'projects',    '{}', 1),
  ('lead',  'leads',       '{}', 2),
  ('sched', 'schedule',    '{pid:job,projectId:job,jobId:job}', 3),
  ('doc',   'projectDocs', '{pid:job,projectId:job,jobId:job}', 4),
  ('est',   'estimates',   '{pid:job,projectId:job,leadId:lead}', 5),
  ('inv',   'invs',        '{pid:job,projectId:job,jobId:job}', 6),
  ('co',    'cos',         '{pid:job,projectId:job}', 7),
  ('exp',   'expenses',    '{pid:job,projectId:job,jobId:job}', 8),
  ('leadq', null,          '{}', 9),
  ('mktlead', null,        '{}', 10),
  ('mktjob',  null,        '{}', 11),
  ('mktdoc',  null,        '{}', 12)
on conflict (kind) do update set src_key = excluded.src_key, parents = excluded.parents, ord = excluded.ord;
insert into public.gc_rec_kinds (kind, src_key, parents, ord, shared) values
  ('cust', 'customers', '{}', 13, false),
  ('sub',  'subs',      '{}', 14, true),
  ('vend', 'vendors',   '{}', 15, true)
on conflict (kind) do update set src_key = excluded.src_key, parents = excluded.parents, ord = excluded.ord, shared = excluded.shared;
create or replace function public.gc_rec_kind_shared(p_kind text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select shared from public.gc_rec_kinds where kind = p_kind), false);
$$;

create table if not exists public.gc_people (
  name_key   text primary key,             -- lower(name) or lower(e-mail)
  email      text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.gc_rec_alarm (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  key        text, kind text, why text,
  n_before   int, n_after int, n_missing int,
  detail     jsonb,
  resolved   boolean not null default false
);
create table if not exists public.gc_rec_shadow_report (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  kind       text, key text,
  n_kv       int, n_rec int, missing_in_rec int, extra_in_rec int, differ int,
  sample     jsonb,
  ok         boolean
);

-- 1. helpers ------------------------------------------------------------------------------------
create or replace function public.gc_my_email()
returns text language sql stable set search_path = public, pg_temp as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
grant execute on function public.gc_my_email() to authenticated, service_role;

-- the Marketing Manager check (docs/marketing-role.sql makes the real one; this stand-in answers "no" until it is run)
do $$
begin
  if to_regprocedure('public.gc_is_marketing()') is null then
    execute $f$create function public.gc_is_marketing() returns boolean language sql stable set search_path = public, pg_temp as 'select false'$f$;
    execute 'grant execute on function public.gc_is_marketing() to authenticated';
  end if;
end $$;

-- a gc_kv value as a list (jsonb array, JSON text, or {v:[…]})
create or replace function public.gc_rec_as_list(v jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
begin
  if v is null then return '[]'::jsonb; end if;
  if jsonb_typeof(v) = 'array' then return v; end if;
  if jsonb_typeof(v) = 'string' then
    begin return public.gc_rec_as_list((v #>> '{}')::jsonb); exception when others then return '[]'::jsonb; end;
  end if;
  if jsonb_typeof(v) = 'object' and jsonb_typeof(v->'v') = 'array' then return v->'v'; end if;
  return '[]'::jsonb;
end $$;

-- the names in one field value (text, list of text, list of {name,email}, {name,email})
create or replace function public.gc_rec_names(v jsonb)
returns setof text language sql immutable set search_path = public, pg_temp as $$
  select lower(btrim(x)) from (
    select case jsonb_typeof(v) when 'string' then v #>> '{}' end as x
    union all select e #>> '{}' from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) e where jsonb_typeof(e) = 'string'
    union all select e->>'email' from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) e where jsonb_typeof(e) = 'object'
    union all select e->>'name'  from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) e where jsonb_typeof(e) = 'object'
    union all select v->>'email' where jsonb_typeof(v) = 'object'
    union all select v->>'name'  where jsonb_typeof(v) = 'object'
  ) t where coalesce(btrim(x), '') <> '';
$$;

-- the e-mails named on one record (scopestore-core.js ownWho)
create or replace function public.gc_rec_cust_keys(p_kind text, d jsonb)
returns text[] language sql immutable set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct x order by x), '{}') from (
    select 'id:' || btrim(d->>'id') as x where p_kind = 'cust' and btrim(coalesce(d->>'id', '')) <> ''
    union select 'id:' || btrim(d->>f) from unnest(array['customerId', 'custId', 'clientId']) f
      where p_kind in ('job', 'lead') and jsonb_typeof(d->f) in ('string', 'number') and btrim(d->>f) <> ''
    union select 'n:' || lower(btrim(d->>f)) from unnest(case p_kind when 'job' then array['client', 'customer', 'clientName']
                                                                 when 'lead' then array['name', 'client', 'customer', 'clientName']
                                                                 when 'cust' then array['name', 'company'] else array[]::text[] end) f
      where jsonb_typeof(d->f) = 'string' and btrim(d->>f) <> ''
  ) q;
$$;

create or replace function public.gc_rec_own_who(d jsonb)
returns text[] language sql stable set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct e order by e), '{}') from (
    select coalesce(p.email, case when n like '%@%' then n end) as e
    from unnest(array['pm', 'apm', 'estimator', 'assignedTo', 'super', 'author', 'coAssignees']) f
    cross join lateral public.gc_rec_names(d->f) n
    left join public.gc_people p on p.name_key = n
  ) t where e is not null;
$$;

-- archived / deleted in the record (cold by the 90-day clock is added by the stamp)
create or replace function public.gc_rec_archived(d jsonb)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select coalesce(d->>'archived', '') = 'true' or coalesce(d->>'deleted', '') = 'true' or lower(coalesce(d->>'status', '')) = 'archived';
$$;
-- closed (the PM's ✅ Close out job → closedAt) more than 90 days ago
create or replace function public.gc_rec_cold(d jsonb)
returns boolean language plpgsql stable set search_path = public, pg_temp as $$
declare t timestamptz;
begin
  if coalesce(d->>'closedAt', '') = '' then return false; end if;
  begin t := (d->>'closedAt')::timestamptz; exception when others then return false; end;
  return t < now() - interval '90 days';
end $$;

-- the 🙋 Unclaimed leads card, or null (scopestore-core.js queueCard)
create or replace function public.gc_rec_queue_card(l jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare area text;
begin
  if l is null or coalesce(l->>'id', '') = '' then return null; end if;
  if btrim(coalesce(l->>'pm', '')) <> '' or btrim(coalesce(l->>'assignedTo', '')) <> '' or btrim(coalesce(l->>'estimator', '')) <> ''
     or (jsonb_typeof(l->'coAssignees') = 'array' and jsonb_array_length(l->'coAssignees') > 0) then return null; end if;     -- claimed
  if public.gc_rec_archived(l) or coalesce(l->>'stage', '') ~* '^(won|lost|closed|dead|junk|spam|sold|converted)'
     or btrim(coalesce(l->>'convertedTo', '')) <> '' or btrim(coalesce(l->>'projectId', '')) <> '' then return null; end if;   -- closed
  if (coalesce(l->>'leadKind', '') || ' ' || coalesce(l->>'type', '')) ~* 'commercial' or btrim(coalesce(l->>'bidStatus', '')) <> ''
     or btrim(coalesce(l->>'bidDue', '')) <> '' or btrim(coalesce(l->>'gc', '')) <> '' or coalesce(l->>'source', '') ~* 'bid platform' then return null; end if;   -- a bid: never
  area := case when btrim(coalesce(l->>'city', '')) <> '' then concat_ws(', ', nullif(btrim(l->>'city'), ''), nullif(btrim(coalesce(l->>'state', '')), ''))
               else coalesce(substring(coalesce(l->>'address', '') from ',\s*([^,\d][^,]*?)\s*,\s*[A-Z]{2}\M'), btrim(coalesce(l->>'zip', ''))) end;
  return jsonb_build_object('id', l->>'id', 'leadId', l->>'id', 'name', left(coalesce(nullif(btrim(coalesce(l->>'name', '')), ''), nullif(btrim(coalesce(l->>'client', '')), ''), 'New lead'), 60),
    'area', left(coalesce(area, ''), 40), 'job', left(btrim(coalesce(l->>'type', l->>'jobType', '')), 40), 'source', left(coalesce(nullif(btrim(coalesce(l->>'source', '')), ''), 'Lead'), 40),
    'queuedAt', coalesce(l->'lq'->>'queuedAt', l->>'createdAt', ''), 'stage', coalesce(l->>'stage', ''));
end $$;

-- ── the Marketing Manager's view (owner 12/17): Google LSA leads, all jobs and all their photos; no money, no payroll,
--    no customer phone / e-mail on jobs (an LSA lead keeps what the LSA lead itself shows). scopestore-core.js has the same lists.
create or replace function public.gc_rec_money_keys()
returns text[] language sql immutable as $$
  select array['contract', 'contractAmount', 'contractFrom', 'price', 'amount', 'amt', 'total', 'totalCharge', 'totalCost', 'cost', 'charge',
    'margin', 'profit', 'budget', 'budgets', 'deposit', 'depositAmount', 'paid', 'balance', 'payments', 'invoices', 'draws', 'drawSchedule',
    'commission', 'retainage', 'subs', 'lines', 'estimate', 'estimateTotal', 'value', 'revenue', 'jobCost', 'cos', 'changeOrders', 'payRate', 'pay'];
$$;
create or replace function public.gc_rec_contact_keys()
returns text[] language sql immutable as $$
  select array['clientPhone', 'clientEmail', 'phone', 'email', 'mobile', 'altPhone', 'contactPhone', 'contactEmail', 'clientPhone2', 'billingEmail'];
$$;
create or replace function public.gc_rec_strip(d jsonb, k text[])
returns jsonb language sql immutable as $$ select d - k $$;
create or replace function public.gc_rec_is_lsa(l jsonb)
returns boolean language sql immutable as $$
  select (coalesce(l->>'source', '') || ' ' || coalesce(l->>'leadOrigin', '') || ' ' || coalesce(l->>'origin', '') || ' ' || coalesce(l->>'channel', ''))
         ~* '(\mlsa\M|local services|google guaranteed)';
$$;
-- which jobs the Marketing Manager sees (owner 12/17, corrected): ALL jobs — active, finished and closed (deleted ones never)
create or replace function public.gc_rec_job_active(j jsonb)
returns boolean language sql immutable as $$
  select coalesce(j->>'deleted', '') <> 'true';
$$;
create or replace function public.gc_rec_is_photo(d jsonb)
returns boolean language sql immutable as $$
  select (coalesce(d->>'cat', '') || ' ' || coalesce(d->>'category', '') || ' ' || coalesce(d->>'type', '') || ' ' || coalesce(d->>'kind', '')) ~* 'photo'
      or coalesce(d->>'name', d->>'fileName', '') ~* '\.(jpe?g|png|heic|webp)$';
$$;

-- 2. the people index (from "users" and gc_staff) -----------------------------------------------
create or replace function public.gc_people_refresh()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare changed int := 0; c2 int := 0; u jsonb;
begin
  select value into u from public.gc_kv where key = 'users';
  create temp table if not exists gc_people_new (name_key text primary key, email text) on commit drop;
  truncate gc_people_new;
  insert into gc_people_new
    select lower(btrim(e->>'email')), lower(btrim(e->>'email')) from jsonb_array_elements(public.gc_rec_as_list(u)) e
    where jsonb_typeof(e) = 'object' and coalesce(e->>'email', '') like '%@%' on conflict (name_key) do nothing;
  insert into gc_people_new
    select distinct on (lower(btrim(e->>'name'))) lower(btrim(e->>'name')), lower(btrim(e->>'email')) from jsonb_array_elements(public.gc_rec_as_list(u)) e
    where jsonb_typeof(e) = 'object' and coalesce(e->>'email', '') like '%@%' and btrim(coalesce(e->>'name', '')) <> '' on conflict (name_key) do nothing;
  insert into gc_people_new select lower(email), lower(email) from public.gc_staff on conflict do nothing;
  insert into gc_people_new select distinct on (lower(btrim(name))) lower(btrim(name)), lower(email) from public.gc_staff where btrim(coalesce(name, '')) <> '' on conflict do nothing;
  delete from public.gc_people p where not exists (select 1 from gc_people_new n where n.name_key = p.name_key);
  get diagnostics changed = row_count;
  insert into public.gc_people (name_key, email) select name_key, email from gc_people_new
    on conflict (name_key) do update set email = excluded.email, updated_at = now() where public.gc_people.email <> excluded.email;
  get diagnostics c2 = row_count;
  -- a name now means someone else (or someone new): the jobs and leads are stamped again (their children follow)
  if changed + c2 > 0 then
    update public.gc_rec set data = data where kind in ('job', 'lead');
  end if;
  return changed + c2;
end $$;
revoke all on function public.gc_people_refresh() from public, anon, authenticated;

-- 3. the row stamp (BEFORE insert / update) -----------------------------------------------------
create or replace function public.gc_rec_stamp()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k record; pf text; pfield text; pkind text; pwho text[]; src text;
begin
  new.hash := md5(new.data::text);
  new.archived := public.gc_rec_archived(new.data) or public.gc_rec_cold(new.data);
  if new.kind in ('leadq', 'mktlead', 'mktjob', 'mktdoc') then
    new.who := '{}';
    new.pid := case when new.kind = 'mktdoc' then coalesce(new.data->>'pid', new.data->>'projectId', '') else new.id end;
    new.cls := case when new.kind = 'leadq' then 'staff' else 'mkt' end;
  else
    select * into k from public.gc_rec_kinds where kind = new.kind;
    src := k.src_key;
    new.pid := ''; pwho := '{}';
    if k.parents is not null then
      foreach pf in array k.parents loop
        pfield := split_part(pf, ':', 1); pkind := split_part(pf, ':', 2);
        if btrim(coalesce(new.data->>pfield, '')) <> '' then
          new.pid := btrim(new.data->>pfield);
          select g.who into pwho from public.gc_rec g where g.kind = pkind and g.id = new.pid;
          exit;
        end if;
      end loop;
    end if;
    new.ck := case when new.kind in ('job', 'lead', 'cust') then public.gc_rec_cust_keys(new.kind, new.data) else '{}' end;
    if tg_op = 'INSERT' and coalesce(new.created_by, '') = '' and coalesce(current_setting('gc.from_kv', true), '') <> '1' then   -- a record saved on its own, not a copy of a whole list
      new.created_by := lower(coalesce(nullif(current_setting('gc.by', true), ''), public.gc_my_email(), ''));
    end if;
    if new.kind = 'cust' then   -- the people of every job / lead that names this customer; until one does, whoever typed it in
      select coalesce(array_agg(distinct e), '{}') into pwho from public.gc_rec g, unnest(g.who) e
        where g.kind in ('job', 'lead') and not g.deleted and g.ck && new.ck;
      if coalesce(array_length(pwho, 1), 0) = 0 and coalesce(new.created_by, '') like '%@%' then pwho := array[new.created_by]; end if;
    end if;
    new.who := (select coalesce(array_agg(distinct e order by e), '{}') from unnest(public.gc_rec_own_who(new.data) || coalesce(pwho, '{}')) e);
    new.cls := public.gc_kv_class(src);
  end if;
  if tg_op = 'UPDATE' and new.hash = old.hash and new.deleted = old.deleted and new.who = old.who and new.pid = old.pid and new.cls = old.cls and new.archived = old.archived and new.ck = old.ck then
    return null;                                     -- nothing changed: no new rev, no feed event
  end if;
  new.rev := nextval('public.gc_rec_rev');
  new.updated_at := now();
  new.updated_by := coalesce(nullif(current_setting('gc.by', true), ''), public.gc_my_email(), '');
  return new;
end $$;
revoke all on function public.gc_rec_stamp() from public, anon, authenticated;
drop trigger if exists gc_rec_stamp on public.gc_rec;
create trigger gc_rec_stamp before insert or update on public.gc_rec
  for each row execute function public.gc_rec_stamp();

-- a derived row: upsert it, or flag it deleted (never removed)
create or replace function public.gc_rec_derive(p_kind text, p_id text, p_data jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_data is not null then
    insert into public.gc_rec (kind, id, data, deleted) values (p_kind, p_id, p_data, false)
      on conflict (kind, id) do update set data = excluded.data, deleted = false;
  else
    update public.gc_rec set deleted = true where kind = p_kind and id = p_id and not deleted;
  end if;
end $$;
revoke all on function public.gc_rec_derive(text, text, jsonb) from public, anon, authenticated;

-- 4. after a job / lead / document changes: children follow (people), the derived rows follow --------
create or replace function public.gc_rec_after()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare mkt_on boolean; was_on boolean; d record;
begin
  if new.kind in ('job', 'lead') and (tg_op = 'INSERT' or new.who is distinct from old.who) then
    update public.gc_rec c set data = c.data
      where c.pid = new.id and c.kind in (select kind from public.gc_rec_kinds g where exists (select 1 from unnest(g.parents) p where split_part(p, ':', 2) = new.kind));
  end if;
  -- the customers a job / lead names follow its people (both the customers it names now and the ones it named before)
  if new.kind in ('job', 'lead') and (tg_op = 'INSERT' or new.who is distinct from old.who or new.ck is distinct from old.ck or new.deleted is distinct from old.deleted) then
    update public.gc_rec c set data = c.data
      where c.kind = 'cust' and c.ck && (new.ck || case when tg_op = 'UPDATE' then old.ck else '{}'::text[] end);
  end if;
  if new.kind = 'lead' then
    perform public.gc_rec_derive('leadq', new.id, case when new.deleted then null else public.gc_rec_queue_card(new.data) end);
    perform public.gc_rec_derive('mktlead', new.id, case when new.deleted or not public.gc_rec_is_lsa(new.data) then null else public.gc_rec_strip(new.data, public.gc_rec_money_keys()) end);
  elsif new.kind = 'job' then
    mkt_on := not new.deleted and public.gc_rec_job_active(new.data);
    perform public.gc_rec_derive('mktjob', new.id, case when mkt_on then public.gc_rec_strip(new.data, public.gc_rec_money_keys() || public.gc_rec_contact_keys()) else null end);
    was_on := tg_op = 'UPDATE' and not old.deleted and public.gc_rec_job_active(old.data);
    if mkt_on is distinct from was_on then
      for d in select * from public.gc_rec where kind = 'doc' and pid = new.id loop
        perform public.gc_rec_derive('mktdoc', d.id, case when mkt_on and not d.deleted and public.gc_rec_is_photo(d.data) then public.gc_rec_strip(d.data, public.gc_rec_money_keys()) else null end);
      end loop;
    end if;
  elsif new.kind = 'doc' then
    mkt_on := not new.deleted and public.gc_rec_is_photo(new.data)
              and exists (select 1 from public.gc_rec j where j.kind = 'job' and j.id = new.pid and not j.deleted and public.gc_rec_job_active(j.data));
    perform public.gc_rec_derive('mktdoc', new.id, case when mkt_on then public.gc_rec_strip(new.data, public.gc_rec_money_keys()) else null end);
  end if;
  return null;
end $$;
revoke all on function public.gc_rec_after() from public, anon, authenticated;
drop trigger if exists gc_rec_after on public.gc_rec;
create trigger gc_rec_after after insert or update on public.gc_rec
  for each row execute function public.gc_rec_after();

-- the 90-day clock: rows that went cold since their last change (nightly, or any time)
create or replace function public.gc_rec_cold_sweep()
returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update public.gc_rec set data = data where not archived and kind in ('job') and public.gc_rec_cold(data);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.gc_rec_cold_sweep() from public, anon, authenticated;
grant execute on function public.gc_rec_cold_sweep() to service_role;

-- 5. the copier: gc_kv → gc_rec -----------------------------------------------------------------
create or replace function public.gc_rec_copy_list(p_kind text, p_key text, p_list jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n_before int; n_after int; missing text[]; lim int; out jsonb; nmiss int; r record; m jsonb; kept int := 0;
begin
  perform set_config('gc.from_kv', '1', true);
  select count(*) into n_before from public.gc_rec where kind = p_kind and not deleted;
  select coalesce(array_agg(g.id), '{}') into missing from public.gc_rec g
    where g.kind = p_kind and not g.deleted
      and not exists (select 1 from jsonb_array_elements(p_list) e where jsonb_typeof(e) = 'object' and e->>'id' = g.id);
  nmiss := coalesce(array_length(missing, 1), 0);
  n_after := (select count(distinct e->>'id') from jsonb_array_elements(p_list) e where jsonb_typeof(e) = 'object' and coalesce(e->>'id', '') <> '');
  lim := greatest(20, ceil(n_before * 0.10)::int);
  if nmiss > lim then
    insert into public.gc_rec_alarm (key, kind, why, n_before, n_after, n_missing, detail)
      values (p_key, p_kind, 'mass delete refused', n_before, n_after, nmiss, jsonb_build_object('sample', to_jsonb(missing[1:20]), 'by', public.gc_my_email()));
  elsif nmiss > 0 then
    update public.gc_rec set deleted = true where kind = p_kind and id = any (missing);
  end if;
  -- the changed rows only; each is merged field by field onto what is stored (an older copy never puts back an older value)
  for r in
    select distinct on (e->>'id') e->>'id' as id, e as inc, g.data as cur, g.deleted as was_del, (g.id is null) as fresh
    from jsonb_array_elements(p_list) with ordinality t(e, o)
    left join public.gc_rec g on g.kind = p_kind and g.id = e->>'id'
    where jsonb_typeof(e) = 'object' and coalesce(e->>'id', '') <> ''
    order by e->>'id', o desc
  loop
    continue when not r.fresh and not r.was_del and md5(r.inc::text) = (select hash from public.gc_rec where kind = p_kind and id = r.id);
    if r.fresh then
      insert into public.gc_rec (kind, id, data, deleted) values (p_kind, r.id, r.inc, false) on conflict (kind, id) do nothing;
      continue;
    end if;
    m := public.gc_rec_merge(r.cur, r.inc, null);
    if m = r.inc then
      update public.gc_rec set data = r.inc, deleted = false where kind = p_kind and id = r.id;
    else
      -- newer fields were kept: this row goes back into the list too (the write-back, when installed), so the list is corrected
      kept := kept + 1;
      perform set_config('gc.from_kv', '', true);
      update public.gc_rec set data = m, deleted = false where kind = p_kind and id = r.id;
      perform set_config('gc.from_kv', '1', true);
    end if;
  end loop;
  out := jsonb_build_object('kind', p_kind, 'before', n_before, 'after', n_after, 'missing', nmiss, 'refused', nmiss > lim, 'kept_newer', kept);
  perform set_config('gc.from_kv', '', true);
  return out;
end $$;
revoke all on function public.gc_rec_copy_list(text, text, jsonb) from public, anon, authenticated;

create or replace function public.gc_rec_from_kv()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare base text; k text; n int; i int; lst jsonb := '[]'::jsonb; c jsonb;
begin
  if coalesce(current_setting('gc.from_rec', true), '') = '1' then return null; end if;   -- the write-back's own save
  begin
    if new.key = 'users' then perform public.gc_people_refresh(); return null; end if;
    base := regexp_replace(new.key, '__manifest$', '');
    select kind into k from public.gc_rec_kinds where src_key = base and enabled;
    if k is null then return null; end if;
    if new.key like '%\_\_manifest' then
      if not coalesce((new.value->>'chunked')::boolean, false) then return null; end if;
      n := coalesce((new.value->>'count')::int, 0);
      for i in 0 .. n - 1 loop
        select value into c from public.gc_kv where key = base || '__chunk' || i;
        if c is null then
          insert into public.gc_rec_alarm (key, kind, why, detail) values (new.key, k, 'chunk missing: not copied', jsonb_build_object('chunk', i));
          return null;
        end if;
        lst := lst || public.gc_rec_as_list(c);
      end loop;
    else
      lst := public.gc_rec_as_list(new.value);
    end if;
    perform public.gc_rec_copy_list(k, new.key, lst);
  exception when others then
    begin
      insert into public.gc_rec_alarm (key, why, detail) values (new.key, 'copy failed', jsonb_build_object('error', sqlerrm, 'state', sqlstate));
    exception when others then null;
    end;
  end;
  return null;
end $$;
revoke all on function public.gc_rec_from_kv() from public, anon, authenticated;
drop trigger if exists gc_rec_from_kv on public.gc_kv;
create trigger gc_rec_from_kv after insert or update on public.gc_kv
  for each row when (new.key in ('users', 'projects', 'leads', 'schedule', 'projectDocs', 'estimates', 'invs', 'cos', 'expenses', 'customers', 'subs', 'vendors')
                     or new.key like '%\_\_manifest')
  execute function public.gc_rec_from_kv();

-- 6. backfill (run once now; again any time — unchanged rows are skipped) ------------------------
create or replace function public.gc_rec_list_of(p_src text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare lst jsonb; man jsonb; c jsonb; n int; i int;
begin
  select value into man from public.gc_kv where key = p_src || '__manifest';
  if man is not null and coalesce((man->>'chunked')::boolean, false) then
    lst := '[]'::jsonb; n := coalesce((man->>'count')::int, 0);
    for i in 0 .. n - 1 loop select value into c from public.gc_kv where key = p_src || '__chunk' || i; lst := lst || public.gc_rec_as_list(c); end loop;
    return lst;
  end if;
  select public.gc_rec_as_list(value) into lst from public.gc_kv where key = p_src;
  return lst;
end $$;
revoke all on function public.gc_rec_list_of(text) from public, anon, authenticated;

create or replace function public.gc_rec_backfill()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; lst jsonb; out jsonb := '[]'::jsonb;
begin
  perform public.gc_people_refresh();
  for r in select * from public.gc_rec_kinds where src_key is not null and enabled order by ord loop
    lst := public.gc_rec_list_of(r.src_key);
    if lst is null then continue; end if;
    out := out || jsonb_build_array(public.gc_rec_copy_list(r.kind, r.src_key, lst));
  end loop;
  return out;
end $$;
revoke all on function public.gc_rec_backfill() from public, anon, authenticated;
grant execute on function public.gc_rec_backfill() to service_role;

-- 7. rules ---------------------------------------------------------------------------------------
create or replace function public.gc_rec_cls_ok(c text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when c = 'admin' then public.gc_is_admin()
              when c = 'payroll' then public.gc_can_payroll()
              when c = 'mkt' then public.gc_is_admin() or public.gc_is_marketing()
              else public.gc_is_staff() end;
$$;
revoke all on function public.gc_rec_cls_ok(text) from public, anon;
grant execute on function public.gc_rec_cls_ok(text) to authenticated;

-- who may read one row. Stage 2a: every staff member, by class (today's gc_kv rule); the marketing kinds: admins + Marketing.
-- docs/storage-rec-scope.sql replaces this function with the per-person rule; the policies stay the same.
create or replace function public.gc_rec_can_read(p_kind text, p_who text[], p_cls text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.gc_rec_cls_ok(p_cls);
$$;
create or replace function public.gc_rec_can_write(p_kind text, p_who text[], p_cls text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.gc_is_staff() and p_kind not in ('leadq', 'mktlead', 'mktjob', 'mktdoc')
     and (case when p_cls in ('admin', 'adminwrite') then public.gc_is_admin() when p_cls = 'payroll' then public.gc_can_payroll() else true end);
$$;
revoke all on function public.gc_rec_can_read(text, text[], text), public.gc_rec_can_write(text, text[], text) from public, anon;
grant execute on function public.gc_rec_can_read(text, text[], text), public.gc_rec_can_write(text, text[], text) to authenticated;

alter table public.gc_rec enable row level security;
drop policy if exists gc_rec_read on public.gc_rec;
drop policy if exists gc_rec_insert on public.gc_rec;
drop policy if exists gc_rec_update on public.gc_rec;
create policy gc_rec_read on public.gc_rec for select to authenticated using (public.gc_rec_can_read(kind, who, cls));
create policy gc_rec_insert on public.gc_rec for insert to authenticated with check (public.gc_rec_can_write(kind, who, cls));
create policy gc_rec_update on public.gc_rec for update to authenticated using (public.gc_rec_can_read(kind, who, cls)) with check (public.gc_rec_can_write(kind, who, cls));
-- no DELETE rule: nobody deletes through the API (archive, never delete)
revoke all on public.gc_rec from anon, authenticated;
grant select, insert, update on public.gc_rec to authenticated;
grant all on public.gc_rec to service_role;
grant usage on sequence public.gc_rec_rev to authenticated, service_role;
do $$ declare t text; begin
  foreach t in array array['gc_rec_kinds', 'gc_people', 'gc_rec_alarm', 'gc_rec_shadow_report'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
drop policy if exists gc_rec_kinds_read on public.gc_rec_kinds;
create policy gc_rec_kinds_read on public.gc_rec_kinds for select to authenticated using (public.gc_is_staff());
grant select on public.gc_rec_kinds to authenticated;
drop policy if exists gc_rec_alarm_read on public.gc_rec_alarm;
create policy gc_rec_alarm_read on public.gc_rec_alarm for select to authenticated using (public.gc_is_admin());
grant select on public.gc_rec_alarm to authenticated;
drop policy if exists gc_rec_shadow_read on public.gc_rec_shadow_report;
create policy gc_rec_shadow_read on public.gc_rec_shadow_report for select to authenticated using (public.gc_is_admin());
grant select on public.gc_rec_shadow_report to authenticated;

-- the live feed carries gc_rec (Supabase realtime applies the read rule: each person gets only rows they may read)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gc_rec') then
    execute 'alter publication supabase_realtime add table public.gc_rec';
  end if;
end $$;

-- 8. saving records (stage 2c uses these; harmless before) ---------------------------------------
--    One record: base_rev = the rev this computer last saw (null = "I don't know": no check; 0 = "new"). A different rev in the
--    cloud = conflict, nothing saved. security definer, with the checks done here: the caller must be able to read the row as it
--    is (or it is new) and to write the kind; so a scoped person may hand his own job to someone else.
-- field-by-field merge with field stamps (the rule of localsafe-core.js guardList / scopestore-core.js mergeRec):
--   a field's time is its own stamp _fe[f].at (or .t), else the record's stamp (updatedAt / updated_at / savedAt / modified) —
--   except that an incoming copy which stamps fields but not this one counts as older than a stored stamp for it;
--   for each field considered (p_fields, or every field when null) the incoming value lands unless the stored one is NEWER —
--   then the stored value stays (lists of entries with ids — notes, logs — keep both sides' entries);
--   bookkeeping fields: updatedAt / savedAt = the newer, _fe = the newer stamp per field, _sv = the higher.
-- A save from an older copy can never put back an older value of any field.
create or replace function public.gc_rec_stamp_of(r jsonb)
returns text language sql immutable set search_path = public, pg_temp as $$
  select coalesce(nullif(r->>'updatedAt', ''), nullif(r->>'updated_at', ''), nullif(r->>'savedAt', ''), nullif(r->>'modified', ''), '');
$$;
-- a stamp as milliseconds (ISO text or epoch digits; like localsafe-core.js ms), so different spellings compare right
create or replace function public.gc_rec_ms(v text)
returns double precision language plpgsql immutable set search_path = public, pg_temp as $$
begin
  if coalesce(v, '') = '' then return 0; end if;
  if v ~ '^\d{10,}$' then return v::double precision; end if;
  return extract(epoch from v::timestamptz) * 1000;
exception when others then return 0;
end $$;
create or replace function public.gc_rec_field_at(r jsonb, f text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select coalesce(nullif(r->'_fe'->f->>'at', ''), nullif(r->'_fe'->f->>'t', ''), public.gc_rec_stamp_of(r));
$$;
create or replace function public.gc_rec_is_id_list(v jsonb)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select jsonb_typeof(v) = 'array' and jsonb_array_length(v) > 0
     and not exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'object' or coalesce(e->>'id', '') = '');
$$;
-- both sides' entries of a list: entries with ids by id; a log (a field named …Log / …log: {at, by, from, to} entries) by the whole entry
create or replace function public.gc_rec_union(f text, a jsonb, b jsonb)
returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select case
    when public.gc_rec_is_id_list(a) and public.gc_rec_is_id_list(b) then
      a || coalesce((select jsonb_agg(e) from jsonb_array_elements(b) e where not exists (select 1 from jsonb_array_elements(a) c where c->>'id' = e->>'id')), '[]'::jsonb)
    when f ~* 'log$' and jsonb_typeof(a) = 'array' and jsonb_typeof(b) = 'array' then
      a || coalesce((select jsonb_agg(e) from jsonb_array_elements(b) e where not exists (select 1 from jsonb_array_elements(a) c where c = e)), '[]'::jsonb)
    else null end;
$$;
drop function if exists public.gc_rec_merge(jsonb, jsonb, text[]);
-- p_was (sent with p_fields by this build): the values these fields had in the copy the device started from. Then the rule is exact:
--   the stored value is what the device started from → the device's value lands (stamped or not: a robot's save too);
--   the stored value changed since (someone else's save, another device's robot) → the device's value lands only with its own newer
--   field stamp; otherwise the stored value stays (logs and entry lists keep both sides' entries).
create or replace function public.gc_rec_merge(cur jsonb, inc jsonb, p_fields text[] default null, p_was jsonb default null)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare out jsonb := cur; f text; tc text; ti text; fe jsonb; k text; u jsonb; meta text[] := array['updatedAt', 'updated_at', 'savedAt', 'updatedBy', 'modified', '_fe', '_ls', '_sv'];
begin
  if cur is null or jsonb_typeof(cur) <> 'object' then return inc; end if;
  if inc is null or jsonb_typeof(inc) <> 'object' then return cur; end if;
  for f in select x from unnest(coalesce(p_fields, array(select jsonb_object_keys(cur) union select jsonb_object_keys(inc)))) x loop
    continue when f = any (meta) or f = 'id';
    tc := public.gc_rec_field_at(cur, f);
    if jsonb_typeof(p_was) = 'object' then
      ti := coalesce(nullif(inc->'_fe'->f->>'at', ''), nullif(inc->'_fe'->f->>'t', ''), '');
      if coalesce(cur->f, 'null'::jsonb) = coalesce(p_was->f, 'null'::jsonb) then          -- nobody changed it since this device's copy
        -- …unless both carry their own field stamp and the device's is older (a copy older than the one it says it started from)
        continue when ti <> '' and coalesce(cur->'_fe'->f->>'at', cur->'_fe'->f->>'t', '') <> '' and public.gc_rec_ms(ti) < public.gc_rec_ms(coalesce(cur->'_fe'->f->>'at', cur->'_fe'->f->>'t'));
        if f ~* 'log$' and jsonb_typeof(cur->f) = 'array' and jsonb_typeof(inc->f) = 'array' then   -- a log only grows: never an entry dropped
          out := jsonb_set(out, array[f], public.gc_rec_union(f, inc->f, cur->f)); continue;
        end if;
        if inc ? f then out := jsonb_set(out, array[f], inc->f); else out := out - f; end if;
        continue;
      end if;
      u := public.gc_rec_union(f, cur->f, inc->f);
      if u is not null then out := jsonb_set(out, array[f], u);                             -- both changed a log / entry list: both sides
      elsif ti <> '' and public.gc_rec_ms(ti) > public.gc_rec_ms(tc) then
        if inc ? f then out := jsonb_set(out, array[f], inc->f); else out := out - f; end if;
      end if;
      continue;
    end if;
    -- a copy that stamps its fields (_fe) but has no stamp for this one never changed it on purpose: it is older than a stamped value
    ti := coalesce(nullif(inc->'_fe'->f->>'at', ''), nullif(inc->'_fe'->f->>'t', ''),
                   case when jsonb_typeof(inc->'_fe') = 'object' and jsonb_typeof(cur->'_fe') = 'object' and (cur->'_fe') ? f then '' else public.gc_rec_stamp_of(inc) end);
    if public.gc_rec_ms(tc) > public.gc_rec_ms(ti) then
      u := public.gc_rec_union(f, cur->f, inc->f);
      if u is not null and u <> cur->f then out := jsonb_set(out, array[f], u); end if;   -- both sides' entries
      continue;                                                   -- the stored value is newer: it stays
    end if;
    if inc ? f then out := jsonb_set(out, array[f], inc->f); else out := out - f; end if;
  end loop;
  -- bookkeeping
  foreach k in array array['updatedAt', 'savedAt'] loop
    if public.gc_rec_ms(inc->>k) > public.gc_rec_ms(cur->>k) then out := jsonb_set(out, array[k], inc->k); end if;
  end loop;
  if coalesce(inc->>'_sv', '') ~ '^\d+$' and (coalesce(cur->>'_sv', '') !~ '^\d+$' or (inc->>'_sv')::bigint > (cur->>'_sv')::bigint) then out := jsonb_set(out, '{_sv}', inc->'_sv'); end if;
  if public.gc_rec_ms(public.gc_rec_stamp_of(inc)) > public.gc_rec_ms(public.gc_rec_stamp_of(cur)) and inc ? 'updatedBy' then out := jsonb_set(out, '{updatedBy}', inc->'updatedBy'); end if;
  if jsonb_typeof(cur->'_fe') = 'object' or jsonb_typeof(inc->'_fe') = 'object' then
    fe := case when jsonb_typeof(cur->'_fe') = 'object' then cur->'_fe' else '{}'::jsonb end;
    if jsonb_typeof(inc->'_fe') = 'object' then
      for k in select jsonb_object_keys(inc->'_fe') loop
        if not (fe ? k) or public.gc_rec_ms(coalesce(inc->'_fe'->k->>'at', inc->'_fe'->k->>'t')) > public.gc_rec_ms(coalesce(fe->k->>'at', fe->k->>'t')) then fe := jsonb_set(fe, array[k], inc->'_fe'->k); end if;
      end loop;
    end if;
    out := jsonb_set(out, '{_fe}', fe);
  end if;
  return out;
end $$;

-- p_fields: the fields this device changed against the copy it started from. With them the save is merged field by field onto what
-- is stored (no conflict round trip); without them (an older build) a stale base_rev is still a conflict, and the merge guard applies.
drop function if exists public.gc_rec_put(text, text, jsonb, bigint);
drop function if exists public.gc_rec_put(text, text, jsonb, bigint, text[]);
create or replace function public.gc_rec_put(p_kind text, p_id text, p_data jsonb, p_base_rev bigint default null, p_fields text[] default null, p_was jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare cur record; nrev bigint; src text; merged jsonb;
begin
  if not public.gc_is_staff() and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') <> 'service_role' then
    return jsonb_build_object('ok', false, 'error', 'not staff');
  end if;
  select src_key into src from public.gc_rec_kinds where kind = p_kind;
  if src is null then return jsonb_build_object('ok', false, 'error', 'unknown kind'); end if;
  if coalesce(p_id, '') = '' or coalesce(p_data->>'id', '') <> p_id then
    return jsonb_build_object('ok', false, 'error', 'id');
  end if;
  select * into cur from public.gc_rec where kind = p_kind and id = p_id for update;
  if found then
    if not public.gc_rec_can_read(cur.kind, cur.who, cur.cls) or not public.gc_rec_can_write(cur.kind, cur.who, cur.cls) then
      return jsonb_build_object('ok', false, 'error', 'not yours');
    end if;
    if p_fields is null and p_base_rev is not null and p_base_rev <> cur.rev then
      return jsonb_build_object('ok', false, 'conflict', true, 'id', p_id, 'rev', cur.rev, 'rec', cur.data, 'deleted', cur.deleted);
    end if;
    merged := public.gc_rec_merge(cur.data, p_data, p_fields, case when p_fields is not null then p_was end);
    update public.gc_rec set data = merged, deleted = false where kind = p_kind and id = p_id returning rev into nrev;
    if nrev is null then nrev := cur.rev; end if;    -- unchanged
    if merged is distinct from p_data then            -- the stored row has more: the device takes it (rec); merged = a value it sent was kept out
      return jsonb_build_object('ok', true, 'id', p_id, 'rev', nrev, 'rec', merged,
        'merged', p_fields is null or exists (select 1 from unnest(p_fields) f where merged->f is distinct from p_data->f));
    end if;
  else
    if p_base_rev is not null and p_base_rev <> 0 then
      return jsonb_build_object('ok', false, 'conflict', true, 'id', p_id, 'rev', 0, 'rec', null, 'gone', true);
    end if;
    if not public.gc_rec_can_write(p_kind, '{}', public.gc_kv_class(src)) then
      return jsonb_build_object('ok', false, 'error', 'not allowed');
    end if;
    insert into public.gc_rec (kind, id, data) values (p_kind, p_id, p_data) returning rev into nrev;
  end if;
  return jsonb_build_object('ok', true, 'id', p_id, 'rev', nrev);
end $$;
revoke all on function public.gc_rec_put(text, text, jsonb, bigint, text[], jsonb) from public, anon;
grant execute on function public.gc_rec_put(text, text, jsonb, bigint, text[], jsonb) to authenticated, service_role;

-- many at once: [{kind, id, data, base_rev}] → [{ok, id, rev | conflict…}] (each on its own; one conflict does not stop the rest)
create or replace function public.gc_rec_put_many(p_items jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare it jsonb; out jsonb := '[]'::jsonb;
begin
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    out := out || jsonb_build_array(public.gc_rec_put(it->>'kind', it->>'id', it->'data', nullif(it->>'base_rev', '')::bigint,
                     case when jsonb_typeof(it->'fields') = 'array' then array(select jsonb_array_elements_text(it->'fields')) end,
                     case when jsonb_typeof(it->'was') = 'object' then it->'was' end));
  end loop;
  return out;
end $$;
revoke all on function public.gc_rec_put_many(jsonb) from public, anon;
grant execute on function public.gc_rec_put_many(jsonb) to authenticated, service_role;

-- 9. duplicate / caller check for people who hold only their own records ---------------------------
--    Answers exists / whose / id only — never the record.
create or replace function public.gc_rec_find(p_name text default '', p_address text default '', p_phone text default '')
returns table (kind text, id text, by text, whose text, mine boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  with q as (
    select right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) as ph,
           lower(regexp_replace(substring(coalesce(p_address, '') from '^\s*(\d+\s+[A-Za-z0-9]+)'), '\s+', ' ', 'g')) as ad,
           lower(btrim(coalesce(p_name, ''))) as nm
  ), g as (
    select g.*, array[right(regexp_replace(coalesce(g.data->>'phone', ''), '\D', '', 'g'), 10), right(regexp_replace(coalesce(g.data->>'clientPhone', ''), '\D', '', 'g'), 10),
                      right(regexp_replace(coalesce(g.data->>'mobile', ''), '\D', '', 'g'), 10)] as phs,
           lower(regexp_replace(substring(coalesce(g.data->>'address', '') from '^\s*(\d+\s+[A-Za-z0-9]+)'), '\s+', ' ', 'g')) as ad,
           array[lower(btrim(coalesce(g.data->>'name', ''))), lower(btrim(coalesce(g.data->>'client', '')))] as nms
    from public.gc_rec g where g.kind in ('lead', 'job') and not g.deleted
  )
  select g.kind, g.id,
         case when length(q.ph) >= 7 and q.ph = any (g.phs) then 'phone' when q.ad is not null and q.ad = g.ad then 'address' else 'name' end,
         coalesce(nullif(btrim(coalesce(g.data->>'pm', '')), ''), nullif(btrim(coalesce(g.data->>'assignedTo', '')), ''), nullif(btrim(coalesce(g.data->>'estimator', '')), ''), 'Unassigned'),
         public.gc_my_email() = any (g.who)
  from g, q
  where public.gc_is_staff()
    and ((length(q.ph) >= 7 and q.ph = any (g.phs)) or (q.ad is not null and q.ad = g.ad) or (length(q.nm) >= 4 and q.nm = any (g.nms)))
  limit 10;
$$;
revoke all on function public.gc_rec_find(text, text, text) from public, anon;
grant execute on function public.gc_rec_find(text, text, text) to authenticated, service_role;

-- 10. the shadow comparison (admins / the service key; nightly with pg_cron if it is on, see the end) ---
create or replace function public.gc_rec_shadow_check()
returns setof public.gc_rec_shadow_report language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; lst jsonb; rep public.gc_rec_shadow_report;
begin
  if not (public.gc_is_admin() or session_user in ('postgres', 'supabase_admin')
          or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role') then
    raise exception 'admins only';
  end if;
  for r in select * from public.gc_rec_kinds where src_key is not null and enabled order by ord loop
    lst := coalesce(public.gc_rec_list_of(r.src_key), '[]'::jsonb);
    with kv as (select distinct on (e->>'id') e->>'id' as id, md5(e::text) as h from jsonb_array_elements(lst) with ordinality t(e, o)
                where jsonb_typeof(e) = 'object' and coalesce(e->>'id', '') <> '' order by e->>'id', o desc),
         rc as (select g.id, g.hash as h from public.gc_rec g where g.kind = r.kind and not g.deleted)
    insert into public.gc_rec_shadow_report (kind, key, n_kv, n_rec, missing_in_rec, extra_in_rec, differ, sample, ok)
    select r.kind, r.src_key, (select count(*) from kv), (select count(*) from rc),
           (select count(*) from kv where not exists (select 1 from rc where rc.id = kv.id)),
           (select count(*) from rc where not exists (select 1 from kv where kv.id = rc.id)),
           (select count(*) from kv join rc using (id) where kv.h <> rc.h),
           jsonb_build_object('missing', (select coalesce(jsonb_agg(x.id), '[]') from (select kv.id from kv where not exists (select 1 from rc where rc.id = kv.id) limit 10) x),
                              'extra', (select coalesce(jsonb_agg(y.id), '[]') from (select rc.id from rc where not exists (select 1 from kv where kv.id = rc.id) limit 10) y),
                              'differ', (select coalesce(jsonb_agg(z.id), '[]') from (select kv.id from kv join rc using (id) where kv.h <> rc.h limit 10) z)),
           false
    returning * into rep;
    update public.gc_rec_shadow_report set ok = (missing_in_rec = 0 and extra_in_rec = 0 and differ = 0) where id = rep.id returning * into rep;
    return next rep;
  end loop;
end $$;
revoke all on function public.gc_rec_shadow_check() from public, anon;
grant execute on function public.gc_rec_shadow_check() to authenticated, service_role;

-- 11. run the backfill now, then the first comparison
select public.gc_rec_backfill() as backfill;
select kind, n_kv, n_rec, missing_in_rec, extra_in_rec, differ, ok from public.gc_rec_shadow_check();

-- nightly (only if the pg_cron extension is on in this project — Database → Extensions → pg_cron):
-- select cron.schedule('gc_rec_shadow', '17 8 * * *', $$select public.gc_rec_shadow_check(); select public.gc_rec_cold_sweep()$$);

-- check list: every line should say OK
select 'gc_rec copier on gc_kv' as check, case when exists (select 1 from pg_trigger where tgname = 'gc_rec_from_kv') then 'OK' else 'PROBLEM' end as result
union all select 'gc_rec has no delete rule', case when not exists (select 1 from pg_policies where tablename = 'gc_rec' and cmd in ('DELETE', 'ALL')) then 'OK' else 'PROBLEM' end
union all select 'open alarms', (select case when count(*) = 0 then 'OK' else 'LOOK: ' || count(*) || ' (select * from gc_rec_alarm where not resolved)' end from public.gc_rec_alarm where not resolved);

-- ═══ UNDO (select from here to the end and run) ═══════════════════════════
-- Turn the switches gc_rec_read / gc_rec_write OFF first and run the UNDO of storage-rec-scope.sql and storage-rec-writeback.sql.
-- gc_kv was never changed by this file, so nothing is lost. The gc_rec table is kept (renamed) — archive, never delete:
-- drop trigger if exists gc_rec_from_kv on public.gc_kv;
-- do $$ begin if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'gc_rec') then
--   execute 'alter publication supabase_realtime drop table public.gc_rec'; end if; end $$;
-- alter table if exists public.gc_rec rename to gc_rec_retired;
