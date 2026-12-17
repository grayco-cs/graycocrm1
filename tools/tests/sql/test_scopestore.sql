-- test_scopestore.sql — patch SCOPESTORE: the storage SQL against made-up records.
-- Local:     tools/tests/sql/run_scopestore_sql.sh   (a throw-away local Postgres with tools/tests/sql/supabase_shim.sql)
-- Supabase:  NEVER on the live database. In a scratch project (or a branch database) only, after the storage-*.sql files.
-- Every line of the result should say PASS.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
drop table if exists public.t_results;
create table public.t_results (n serial, name text, ok boolean, detail text);
grant insert, select on public.t_results to authenticated; grant usage on sequence public.t_results_n_seq to authenticated;
create or replace function public.t_ok(p_name text, p_ok boolean, p_detail text default '') returns void language sql as $$
  insert into public.t_results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail) $$;
grant execute on function public.t_ok(text, boolean, text) to authenticated;
create or replace function public.t_as(p_email text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('email', p_email, 'role', 'authenticated')::text, false) $$;
grant execute on function public.t_as(text) to authenticated;

-- people (made up) -------------------------------------------------------------------------------
insert into public.gc_staff (email, name, role, active, profile) values
  ('t.adm1@example.test', 'T Admin', 'admin', true, null),
  ('t.off1@example.test', 'T Office', 'staff', true, 'office'),
  ('t.pm1@example.test', 'T PM One', 'staff', true, 'pm'),
  ('t.pm2@example.test', 'T PM Two', 'staff', true, 'pm'),
  ('t.est1@example.test', 'T Est One', 'staff', true, 'estimator'),
  ('t.sup1@example.test', 'T Super', 'staff', true, 'super')
on conflict (email) do update set role = excluded.role, active = excluded.active, profile = excluded.profile;
insert into public.gc_staff (email, name, role, active, profile, mkt_active) values ('t.mkt1@example.test', 'T Marketing', 'staff', false, 'marketing', true)
on conflict (email) do update set profile = 'marketing', mkt_active = true, active = false;
insert into public.gc_kv (key, value) values ('users', '[{"id":"U1","name":"T PM One","email":"t.pm1@example.test","role":"Project Manager"},{"id":"U2","name":"T PM Two","email":"t.pm2@example.test","role":"Project Manager"},{"id":"U3","name":"T Est One","email":"t.est1@example.test","role":"Estimator"},{"id":"U4","name":"T Super","email":"t.sup1@example.test","role":"Superintendent"}]')
on conflict (key) do update set value = excluded.value;

-- the lists, as the CRM saves them ------------------------------------------------------------------
insert into public.gc_kv (key, value) values ('projects', '[
  {"id":"J1","name":"Job one","pm":"T PM One","status":"active","contract":12345,"clientPhone":"901-555-0101","client":"Alpha Client","address":"10 Sample St, Memphis, TN 38103","updatedAt":"2026-12-01T00:00:00Z"},
  {"id":"J2","name":"Job two","pm":"T PM Two","super":"T Super","status":"active","contract":22222,"client":"Beta Client","updatedAt":"2026-12-01T00:00:00Z"},
  {"id":"J3","name":"Job three","pm":"t.pm2@example.test","coAssignees":["T Est One"],"status":"completed","closedAt":"2026-01-01T00:00:00Z","contract":3,"updatedAt":"2026-12-01T00:00:00Z"}]')
on conflict (key) do update set value = excluded.value;
insert into public.gc_kv (key, value) values ('leads', '[
  {"id":"L1","name":"Lead mine","assignedTo":"T PM One","phone":"901-555-0201","address":"200 Demo Ave, Memphis, TN 38104","stage":"New Lead"},
  {"id":"L2","name":"Lead open","stage":"New Lead","type":"Residential Reno","source":"Website","address":"300 Test Cove, Germantown, TN 38138","createdAt":"2026-12-10T00:00:00Z"},
  {"id":"L3","name":"Bid open","stage":"Estimating","type":"Commercial","leadKind":"Commercial","bidDue":"2026-12-30"},
  {"id":"L4","name":"LSA lead","source":"Google LSA","pm":"T PM Two","phone":"901-555-0204","stage":"Contacted","estimateTotal":9999}]')
on conflict (key) do update set value = excluded.value;
insert into public.gc_kv (key, value) values ('schedule', '[{"id":"S1","pid":"J1","title":"Demo"},{"id":"S2","pid":"J2","title":"Frame"}]') on conflict (key) do update set value = excluded.value;
insert into public.gc_kv (key, value) values ('projectDocs', '[{"id":"D1","pid":"J2","name":"after.jpg","cat":"Photos"},{"id":"D2","pid":"J2","name":"contract.pdf","cat":"Contract"},{"id":"D3","pid":"J1","name":"plan.pdf","cat":"Plans"}]') on conflict (key) do update set value = excluded.value;
insert into public.gc_kv (key, value) values ('estimates', '[{"id":"E1","leadId":"L1","totalCharge":5000},{"id":"E2","pid":"J2","totalCharge":7000}]') on conflict (key) do update set value = excluded.value;

-- 1. the copier -----------------------------------------------------------------------------------
select t_ok('copy: jobs in gc_rec', (select count(*) from gc_rec where kind = 'job' and not deleted) = 3);
select t_ok('who: by name', (select who from gc_rec where kind = 'job' and id = 'J1') = '{t.pm1@example.test}');
select t_ok('who: e-mail + coAssignee', (select who from gc_rec where kind = 'job' and id = 'J3') = '{t.est1@example.test,t.pm2@example.test}');
select t_ok('who: child inherits job', (select who from gc_rec where kind = 'sched' and id = 'S2') = '{t.pm2@example.test,t.sup1@example.test}');
select t_ok('who: estimate inherits lead', (select who from gc_rec where kind = 'est' and id = 'E1') = '{t.pm1@example.test}');
select t_ok('leadq: open homeowner lead has a card', exists (select 1 from gc_rec where kind = 'leadq' and id = 'L2' and not deleted));
select t_ok('leadq: card has only card fields', (select (select array_agg(k order by k) from jsonb_object_keys(data) k) from gc_rec where kind = 'leadq' and id = 'L2') = '{area,id,job,leadId,name,queuedAt,source,stage}',
  (select data::text from gc_rec where kind = 'leadq' and id = 'L2'));
select t_ok('leadq: area', (select data->>'area' from gc_rec where kind = 'leadq' and id = 'L2') = 'Germantown');
select t_ok('leadq: never a commercial bid', not exists (select 1 from gc_rec where kind = 'leadq' and id = 'L3'));
select t_ok('leadq: never a claimed lead', not exists (select 1 from gc_rec where kind = 'leadq' and id in ('L1', 'L4')));
select t_ok('mkt: LSA lead copied, money removed', (select not (data ? 'estimateTotal') and data ? 'phone' from gc_rec where kind = 'mktlead' and id = 'L4'));
select t_ok('mkt: not a non-LSA lead', not exists (select 1 from gc_rec where kind = 'mktlead' and id = 'L1'));
select t_ok('mkt: active job, no contract / phone', (select not (data ? 'contract') and not (data ? 'clientPhone') and data->>'name' = 'Job one' from gc_rec where kind = 'mktjob' and id = 'J1'));
select t_ok('mkt: a closed job too (all jobs), no contract', (select not (data ? 'contract') from gc_rec where kind = 'mktjob' and id = 'J3'));
select t_ok('mkt: the photo of a job', exists (select 1 from gc_rec where kind = 'mktdoc' and id = 'D1' and not deleted));
insert into gc_kv (key, value) values ('projectDocs', (select value || '[{"id":"D4","pid":"J3","name":"before.jpg","cat":"Photos"}]' from gc_kv where key = 'projectDocs')) on conflict (key) do update set value = excluded.value;
select t_ok('mkt: a photo of a closed job too', exists (select 1 from gc_rec where kind = 'mktdoc' and id = 'D4' and not deleted));
select t_ok('mkt: not a contract pdf', not exists (select 1 from gc_rec where kind = 'mktdoc' and id = 'D2'));
select t_ok('cold: closed 90+ days ago is archived', (select archived from gc_rec where kind = 'job' and id = 'J3'));
select t_ok('cold: open job is not', not (select archived from gc_rec where kind = 'job' and id = 'J1'));

-- no-op save: no new rev
do $$ declare r1 bigint; r2 bigint; begin
  select rev into r1 from gc_rec where kind = 'job' and id = 'J2';
  update gc_kv set value = value, updated_at = now() where key = 'projects';
  select rev into r2 from gc_rec where kind = 'job' and id = 'J2';
  perform t_ok('no-op save keeps rev', r1 = r2, r1 || ' / ' || r2);
end $$;

-- 2. reassign: children follow ---------------------------------------------------------------------
update gc_kv set value = jsonb_set(value, '{0,pm}', '"T PM Two"') where key = 'projects';
select t_ok('reassign: job who', (select who from gc_rec where kind = 'job' and id = 'J1') = '{t.pm2@example.test}');
select t_ok('reassign: schedule follows', (select who from gc_rec where kind = 'sched' and id = 'S1') = '{t.pm2@example.test}');
select t_ok('reassign: document follows', (select who from gc_rec where kind = 'doc' and id = 'D3') = '{t.pm2@example.test}');
update gc_kv set value = jsonb_set(value, '{0,pm}', '"T PM One"') where key = 'projects';

-- 3. deletes: one flagged, a mass delete refused -----------------------------------------------------
update gc_kv set value = (select jsonb_agg(e) from jsonb_array_elements(value) e where e->>'id' <> 'S2') where key = 'schedule';
select t_ok('delete: flagged, not removed', (select deleted from gc_rec where kind = 'sched' and id = 'S2'));
insert into gc_kv (key, value) values ('cos', (select jsonb_agg(jsonb_build_object('id', 'C' || g, 'pid', 'J1', 'amt', g)) from generate_series(1, 40) g)) on conflict (key) do update set value = excluded.value;
update gc_kv set value = '[{"id":"C1","pid":"J1","amt":1}]' where key = 'cos';
select t_ok('mass delete refused', (select count(*) from gc_rec where kind = 'co' and not deleted) = 40);
select t_ok('mass delete alarm', exists (select 1 from gc_rec_alarm where why = 'mass delete refused' and kind = 'co'));
update gc_kv set value = (select jsonb_agg(jsonb_build_object('id', 'C' || g, 'pid', 'J1', 'amt', g)) from generate_series(1, 40) g) where key = 'cos';

-- 4. a broken copy never blocks a save ----------------------------------------------------------------
alter table gc_rec rename to gc_rec_hidden;
insert into gc_kv (key, value) values ('expenses', '[{"id":"X1","pid":"J1","amount":5}]') on conflict (key) do update set value = excluded.value;
alter table gc_rec_hidden rename to gc_rec;
select t_ok('save survives a broken copier', (select value->0->>'id' from gc_kv where key = 'expenses') = 'X1');
select t_ok('broken copy -> alarm', exists (select 1 from gc_rec_alarm where why = 'copy failed' and key = 'expenses'));
alter table gc_kv_ping rename to gc_kv_ping_hidden;
update gc_kv set value = '[{"id":"X1","pid":"J1","amount":6}]' where key = 'expenses';
alter table gc_kv_ping_hidden rename to gc_kv_ping;
select t_ok('save survives a broken ping', (select value->0->>'amount' from gc_kv where key = 'expenses') = '6');
select t_ok('ping row written', exists (select 1 from gc_kv_ping where key = 'projects'));

-- 5. gc_kv_patch ------------------------------------------------------------------------------------
select t_as('t.pm1@example.test');
-- (stage 1 runs before the scope; the lock is lifted for these patch checks and put back after)
drop policy gc_scope_kv_lock on gc_kv;
set role authenticated;
select t_ok('patch: one record', (gc_kv_patch('leads', '[{"id":"L1","name":"Lead mine","assignedTo":"T PM One","note":"call back"}]', '{"L1":{"sv":0}}')->>'ok')::boolean);
select t_ok('patch: second, different record (from another device, its own base)', (gc_kv_patch('leads', '[{"id":"L2","name":"Lead open","stage":"Contacted"}]', '{}')->>'ok')::boolean);
reset role;
select t_ok('patch: both survive', (select count(*) from gc_kv, jsonb_array_elements(value) e where key = 'leads' and ((e->>'id' = 'L1' and e->>'note' = 'call back') or (e->>'id' = 'L2' and e->>'stage' = 'Contacted'))) = 2);
select t_ok('patch: _sv', (select e->>'_sv' from gc_kv, jsonb_array_elements(value) e where key = 'leads' and e->>'id' = 'L1') = '1');
set role authenticated;
select t_ok('patch: stale base = conflict, nothing saved', (select (r->>'ok')::boolean = false and jsonb_array_length(r->'conflicts') = 1 from (select gc_kv_patch('leads', '[{"id":"L1","note":"stale"}]', '{"L1":{"sv":0}}') r) x));
select t_ok('patch: new record appended', (gc_kv_patch('leads', '[{"id":"L9","name":"New one"}]', '{}')->>'ok')::boolean);
select t_ok('patch: people list goes whole', (gc_kv_patch('users', '[{"id":"U1"}]', '{}')->>'fallback')::boolean);
select t_ok('patch: documents go whole', (gc_kv_patch('projectDocs', '[{"id":"D1"}]', '{}')->>'fallback')::boolean);
reset role;
select t_ok('patch: still one L1', (select count(*) from gc_kv, jsonb_array_elements(value) e where key = 'leads' and e->>'id' = 'L1') = 1);
select t_ok('patch: copier saw it', (select data->>'note' from gc_rec where kind = 'lead' and id = 'L1') = 'call back');
select t_ok('list: ids + versions', (select count(*) from gc_kv_list('leads')) = 5);
create policy gc_scope_kv_lock on public.gc_kv as restrictive for all to authenticated
  using (not public.gc_rec_exploded_key(key) or not public.gc_me_scoped()) with check (not public.gc_rec_exploded_key(key) or not public.gc_me_scoped());
-- payroll class keys are not patched by staff
select t_as('t.pm1@example.test'); set role authenticated;
do $$ begin perform gc_kv_patch('payrollRuns', '[{"id":"R1"}]', '{}'); perform t_ok('patch: payroll refused for a PM', not exists (select 1 from gc_kv where key = 'payrollRuns'));
exception when others then perform t_ok('patch: payroll refused for a PM', true, sqlerrm); end $$;
reset role;

-- 5b. company directories (customers / subs / vendors) are records too, read whole by every staff member
insert into gc_kv (key, value) values ('customers', '[{"id":"C1","name":"Demo Customer One"},{"id":"C2","name":"Demo Customer Two","pm":"t.pm2@example.test"},{"id":"C3","name":"alpha client "}]'),
  ('subs', '[{"id":"SB1","name":"Demo Stairs Co","trade":"Metal stairs"}]'), ('vendors', '[{"id":"V1","name":"Demo Supply"}]')
on conflict (key) do update set value = excluded.value;
select t_ok('directories: copied as records', (select count(*) from gc_rec where kind in ('cust', 'sub', 'vend') and not deleted) = 5);
select t_ok('customer named by a job: its people', (select 't.pm1@example.test' = any (who) from gc_rec where kind = 'cust' and id = 'C3'), (select who::text from gc_rec where kind = 'cust' and id = 'C3'));
update gc_kv set value = jsonb_set(value, '{0,pm}', '"T PM Two"') where key = 'projects';
select t_ok('job handed on: its customer follows', (select who from gc_rec where kind = 'cust' and id = 'C3') = '{t.pm2@example.test}', (select who::text from gc_rec where kind = 'cust' and id = 'C3'));
update gc_kv set value = jsonb_set(value, '{0,pm}', '"T PM One"') where key = 'projects';
select t_ok('customer named by nobody: office / admin only', (select who from gc_rec where kind = 'cust' and id = 'C1') = '{}');

-- 6. who reads what (stage 2d rules) -----------------------------------------------------------------
select t_as('t.pm1@example.test'); set role authenticated;
select t_ok('PM: every sub and vendor (company directory)', (select count(*) from gc_rec where kind in ('sub', 'vend')) = 2);
select t_ok('PM: only the customers of his own jobs', (select array_agg(id order by id) from gc_rec where kind = 'cust') = '{C3}', (select array_agg(id order by id)::text from gc_rec where kind = 'cust'));
select t_ok('PM: may save his job''s customer', (select (gc_rec_put('cust', 'C3', '{"id":"C3","name":"alpha client ","note":"x"}', null)->>'ok')::boolean));
select t_ok('PM: may not save another PM''s customer', not coalesce((select (gc_rec_put('cust', 'C2', '{"id":"C2","name":"Demo Customer Two","pm":"t.pm2@example.test","note":"x"}', null)->>'ok')::boolean), false));
do $$ begin update gc_kv set value = '[]' where key = 'customers'; perform t_ok('PM: the old customers list is locked', not exists (select 1 from gc_kv where key = 'customers' and value = '[]'::jsonb));
exception when others then perform t_ok('PM: the old customers list is locked', true, sqlerrm); end $$;
select t_ok('PM: own job', exists (select 1 from gc_rec where kind = 'job' and id = 'J1'));
select t_ok('PM: no other PM job', not exists (select 1 from gc_rec where kind = 'job' and id in ('J2', 'J3')));
select t_ok('PM: no other PM contract anywhere', not exists (select 1 from gc_rec where data::text like '%22222%'));
select t_ok('PM: own schedule only', (select array_agg(id order by id) from gc_rec where kind = 'sched' and not deleted) = '{S1}');
select t_ok('PM: own lead + its estimate', exists (select 1 from gc_rec where kind = 'est' and id = 'E1') and not exists (select 1 from gc_rec where kind = 'est' and id = 'E2'));
select t_ok('PM: unclaimed card', exists (select 1 from gc_rec where kind = 'leadq' and id = 'L2'));
select t_ok('PM: not the unclaimed lead itself', not exists (select 1 from gc_rec where kind = 'lead' and id = 'L2'));
select t_ok('PM: no marketing rows', not exists (select 1 from gc_rec where kind like 'mkt%'));
select t_ok('PM: gc_kv job list locked', not exists (select 1 from gc_kv where key = 'projects'));
select t_ok('PM: gc_kv other keys still readable', exists (select 1 from gc_kv where key = 'users'));
do $$ begin update gc_kv set value = '[]' where key = 'projects'; perform t_ok('PM: cannot overwrite gc_kv job list', true);
exception when others then perform t_ok('PM: cannot overwrite gc_kv job list', true, sqlerrm); end $$;
do $$ begin delete from gc_rec where kind = 'job'; perform t_ok('nobody deletes gc_rec', false);
exception when insufficient_privilege then perform t_ok('nobody deletes gc_rec', true); end $$;
select t_ok('find: someone else''s lead, exists/whose only', (select whose = 'T PM Two' and not mine from gc_rec_find('', '', '(901) 555-0204') limit 1));
select t_ok('find: by address', (select id from gc_rec_find('', '10 Sample Street', '') limit 1) = 'J1');
reset role;
select t_ok('gc_kv job list intact', (select jsonb_array_length(value) from gc_kv where key = 'projects') = 3);

select t_as('t.sup1@example.test'); set role authenticated;
select t_ok('super: the job he is on', (select array_agg(id order by id) from gc_rec where kind = 'job') = '{J2}');
select t_ok('super: no unclaimed cards (not a taker)', not exists (select 1 from gc_rec where kind = 'leadq'));
reset role;
select t_as('t.est1@example.test'); set role authenticated;
select t_ok('estimator: co-assigned job', (select array_agg(id order by id) from gc_rec where kind = 'job') = '{J3}');
select t_ok('estimator: unclaimed cards', exists (select 1 from gc_rec where kind = 'leadq' and id = 'L2'));
reset role;
select t_as('t.off1@example.test'); set role authenticated;
select t_ok('office: every job', (select count(*) from gc_rec where kind = 'job') = 3);
select t_ok('office: gc_kv lists', exists (select 1 from gc_kv where key = 'projects'));
select t_ok('office: no payroll keys', not exists (select 1 from gc_kv where key = 'payrollRuns'));
reset role;
insert into gc_kv (key, value) values ('payrollRuns', '[{"id":"R1","net":1}]') on conflict (key) do update set value = excluded.value;
select t_as('t.off1@example.test'); set role authenticated;
select t_ok('office (no payroll flag): payroll hidden', not exists (select 1 from gc_kv where key = 'payrollRuns'));
reset role;
select t_as('t.adm1@example.test'); set role authenticated;
select t_ok('admin: every job + marketing rows', (select count(*) from gc_rec where kind = 'job') = 3 and exists (select 1 from gc_rec where kind = 'mktjob'));
select t_ok('admin: payroll', exists (select 1 from gc_kv where key = 'payrollRuns'));
reset role;
select t_as('t.mkt1@example.test'); set role authenticated;
select t_ok('marketing: only marketing kinds', (select array_agg(distinct kind order by kind) from gc_rec where not deleted) = '{mktdoc,mktjob,mktlead}');
select t_ok('marketing: no money in what he reads', not exists (select 1 from gc_rec where data ?| array['contract', 'totalCharge', 'estimateTotal']));
select t_ok('marketing: no job customer phone', not exists (select 1 from gc_rec where kind = 'mktjob' and data ? 'clientPhone'));
select t_ok('marketing: gc_kv only his keys', not exists (select 1 from gc_kv where key in ('projects', 'leads', 'users')));
reset role;

-- 7. gc_rec_put + write-back -----------------------------------------------------------------------------
select t_as('t.pm1@example.test'); set role authenticated;
do $$ declare r bigint; x jsonb; begin
  select rev into r from gc_rec where kind = 'job' and id = 'J1';
  x := gc_rec_put('job', 'J1', (select data || '{"notes":"put note"}' from gc_rec where kind = 'job' and id = 'J1'), r);
  perform t_ok('put: ok', (x->>'ok')::boolean, x::text);
  x := gc_rec_put('job', 'J1', (select data || '{"notes":"stale"}' from gc_rec where kind = 'job' and id = 'J1'), r);
  perform t_ok('put: stale base = conflict', (x->>'conflict')::boolean, x::text);
  x := gc_rec_put('job', 'J2', '{"id":"J2","name":"hijack","pm":"T PM One"}', null);
  perform t_ok('put: not someone else''s job', not coalesce((x->>'ok')::boolean, false), x::text);
  x := gc_rec_put('sched', 'S9', '{"id":"S9","pid":"J1","title":"new task"}', 0);
  perform t_ok('put: new child on own job', (x->>'ok')::boolean, x::text);
  x := gc_rec_put('job', 'J1', (select data || '{"pm":"T PM Two"}' from gc_rec where kind = 'job' and id = 'J1'), null);
  perform t_ok('put: hand own job to PM Two', (x->>'ok')::boolean, x::text);
  perform t_ok('handed: gone from PM One', not exists (select 1 from gc_rec where kind = 'job' and id = 'J1'));
end $$;
reset role;
select t_ok('write-back: gc_kv job list has the note', (select e->>'notes' from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e->>'id' = 'J1') = 'put note');
select t_ok('write-back: gc_kv job list has the new PM', (select e->>'pm' from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e->>'id' = 'J1') = 'T PM Two');
select t_ok('write-back: new schedule row appended', exists (select 1 from gc_kv, jsonb_array_elements(value) e where key = 'schedule' and e->>'id' = 'S9'));
select t_ok('write-back: list not duplicated', (select count(*) from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e->>'id' = 'J1') = 1);
select t_ok('handed: schedule follows to PM Two', (select who from gc_rec where kind = 'sched' and id = 'S9') = '{t.pm2@example.test}');
select t_ok('no alarms from write-back', not exists (select 1 from gc_rec_alarm where why like 'write-back%'));
-- chunked list write-back
insert into gc_kv (key, value) values ('invs__chunk0', '[{"id":"I1","pid":"J2","amt":1}]'), ('invs__chunk1', '[{"id":"I2","pid":"J2","amt":2}]') on conflict (key) do update set value = excluded.value;
insert into gc_kv (key, value) values ('invs__manifest', '{"chunked":true,"count":2,"sig":["a","b"]}') on conflict (key) do update set value = excluded.value;
select t_ok('chunked: copied', (select count(*) from gc_rec where kind = 'inv') = 2);
select t_as('t.pm2@example.test'); set role authenticated;
select t_ok('chunked: put', (gc_rec_put('inv', 'I2', '{"id":"I2","pid":"J2","amt":20}', null)->>'ok')::boolean);
select t_ok('chunked: put new', (gc_rec_put('inv', 'I3', '{"id":"I3","pid":"J2","amt":3}', 0)->>'ok')::boolean);
reset role;
select t_ok('chunked: patched in its chunk', (select value->0->>'amt' from gc_kv where key = 'invs__chunk1') = '20');
select t_ok('chunked: new one in last chunk', (select jsonb_array_length(value) from gc_kv where key = 'invs__chunk1') = 2);
select t_ok('chunked: manifest sig dropped', (select not (value ? 'sig') from gc_kv where key = 'invs__manifest'));

-- 7b. field stamps: a save from an older copy never puts back an older value ------------------------------
-- the office changes J1's status (stamped); then PM Two (J1 is his now) saves his older copy with a new note
select t_as('t.off1@example.test'); set role authenticated;
select t_ok('office: status saved', (select (gc_rec_put('job', 'J1', (select data from gc_rec where kind = 'job' and id = 'J1')
  || '{"status":"on hold","updatedAt":"2026-12-10T10:00:00Z","_fe":{"status":{"v":"on hold","at":"2026-12-10T10:00:00Z","by":"T Office"}}}'::jsonb, null)->>'ok')::boolean));
reset role;
select t_as('t.pm2@example.test'); set role authenticated;
select t_ok('PM: older copy + new note, fields named', (select (gc_rec_put('job', 'J1',
  '{"id":"J1","name":"Job one","pm":"T PM Two","status":"active","contract":12345,"client":"Alpha Client","notes":"pm note","updatedAt":"2026-12-10T11:00:00Z","_fe":{"notes":{"v":"pm note","at":"2026-12-10T11:00:00Z","by":"T PM Two"}}}',
  null, array['status', 'notes'])->>'merged')::boolean));
reset role;
select t_ok('merge: the newer status stays, the note lands', (select data->>'status' = 'on hold' and data->>'notes' = 'pm note' from gc_rec where kind = 'job' and id = 'J1'), (select (data->>'status') || ' / ' || coalesce(data->>'notes', '') from gc_rec where kind = 'job' and id = 'J1'));
select t_ok('merge: the old list got the merged job too (write-back)', (select e->>'status' = 'on hold' and e->>'notes' = 'pm note' from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e->>'id' = 'J1'));
-- an old build saves the whole list with its older copy of J1 (no stamp for status): the newer status still stays, and the list is put right
update gc_kv set value = (select jsonb_agg(case when e->>'id' = 'J1' then e || '{"status":"active","notes":"pm note","crew":"Blue","updatedAt":"2026-12-10T12:00:00Z","_fe":{"crew":{"at":"2026-12-10T12:00:00Z"}}}'::jsonb else e end) from jsonb_array_elements(value) e) where key = 'projects';
select t_ok('whole-list save from an older copy: status kept, its own new field lands', (select data->>'status' = 'on hold' and data->>'crew' = 'Blue' from gc_rec where kind = 'job' and id = 'J1'), (select data::text from gc_rec where kind = 'job' and id = 'J1'));
select t_ok('…and the old list is corrected', (select e->>'status' = 'on hold' from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e->>'id' = 'J1'));
-- lists of entries with ids (notes / logs): an older copy's entries are added, never dropped
select t_ok('merge: entry lists keep both sides', jsonb_array_length(gc_rec_merge('{"id":"X","log":[{"id":"a"},{"id":"b"}],"_fe":{"log":{"at":"2026-12-02"}}}', '{"id":"X","log":[{"id":"a"},{"id":"c"}],"updatedAt":"2026-12-01"}')->'log') = 3);

-- 7b2. robot saves (contract amount, estimate pipeline, status / contract logs): no field stamps; two devices, different timing.
-- This build sends the values the device started from (was): a robot's value lands when the stored one is what it started from,
-- and never reverts a value another device's robot saved since.
select t_as('t.adm1@example.test'); set role authenticated;
select t_ok('robot A (fresh copy): contract / lead source / estimate value land', (select (gc_rec_put('job', 'J2',
  (select data from gc_rec where kind = 'job' and id = 'J2') || '{"contract":30000,"leadSource":"Google LSA","estValue":31000,"statusLog":[{"at":"2026-12-11T09:00:00Z","by":"auto","to":"active"}]}',
  null, array['contract', 'leadSource', 'estValue', 'statusLog'], '{"contract":22222,"leadSource":null,"estValue":null,"statusLog":null}')->>'ok')::boolean));
select t_ok('robot B (older copy, runs later): told it kept newer values', (select (gc_rec_put('job', 'J2',
  (select data from gc_rec where kind = 'job' and id = 'J2') || '{"contract":25000,"leadSource":"Web","estValue":26000,"statusLog":[{"at":"2026-12-11T09:05:00Z","by":"auto","to":"on hold"}]}',
  null, array['contract', 'leadSource', 'estValue', 'statusLog'], '{"contract":22222,"leadSource":null,"estValue":null,"statusLog":null}')->>'merged')::boolean));
reset role;
select t_ok('robot B did not revert contract / lead source / estimate value', (select data->>'contract' = '30000' and data->>'leadSource' = 'Google LSA' and data->>'estValue' = '31000' from gc_rec where kind = 'job' and id = 'J2'), (select jsonb_build_object('c', data->'contract', 'ls', data->'leadSource', 'ev', data->'estValue')::text from gc_rec where kind = 'job' and id = 'J2'));
select t_ok('…and both robots'' status log entries are kept', (select jsonb_array_length(data->'statusLog') = 2 from gc_rec where kind = 'job' and id = 'J2'));
select t_ok('…and the old job list has the same', (select e->>'contract' = '30000' and jsonb_array_length(e->'statusLog') = 2 from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e->>'id' = 'J2'));
select t_as('t.adm1@example.test'); set role authenticated;
select t_ok('robot B after it caught up (its copy = the stored one): its new value lands', (select (gc_rec_put('job', 'J2',
  (select data from gc_rec where kind = 'job' and id = 'J2') || '{"contract":32000}', null, array['contract'], '{"contract":30000}')->>'ok')::boolean));
select t_ok('…stored: 32000', (select data->>'contract' from gc_rec where kind = 'job' and id = 'J2') = '32000');
-- a robot's value on a record whose other fields moved on (newer updatedAt): it still lands, nobody else changed that field
update gc_rec set data = data || '{"updatedAt":"2026-12-12T00:00:00Z","crew":"Green"}' where kind = 'job' and id = 'J2';
select t_ok('robot on an older copy, field untouched since: lands', (select (gc_rec_put('job', 'J2',
  (select data from gc_rec where kind = 'job' and id = 'J2') || '{"estValue":33000,"updatedAt":"2026-12-01T00:00:00Z"}', null, array['estValue'], '{"estValue":31000}')->>'ok')::boolean));
select t_ok('…stored: 33000', (select data->>'estValue' from gc_rec where kind = 'job' and id = 'J2') = '33000');
reset role;

select t_ok('merge: a stamped value older than the stored stamp never lands, even when the device says it started from the stored value',
  gc_rec_merge('{"id":"X","status":"hold","_fe":{"status":{"at":"2026-12-12T00:00:00Z"}}}', '{"id":"X","status":"active","_fe":{"status":{"at":"2026-12-11T00:00:00Z"}}}', array['status'], '{"status":"hold"}')->>'status' = 'hold');

select t_ok('merge: a log only grows (a copy missing an entry does not drop it)',
  jsonb_array_length(gc_rec_merge('{"id":"X","statusLog":[{"at":"1","to":"a"},{"at":"2","to":"b"}]}', '{"id":"X","statusLog":[{"at":"1","to":"a"}]}', array['statusLog'], '{"statusLog":[{"at":"1","to":"a"},{"at":"2","to":"b"}]}')->'statusLog') = 2);

-- 7c. a customer a PM types in stays with him until a job names it ----------------------------------------
select t_as('t.pm1@example.test'); set role authenticated;
select t_ok('PM: new customer saved', (select (gc_rec_put('cust', 'C9', '{"id":"C9","name":"Gamma Walk-in"}', 0)->>'ok')::boolean));
select t_ok('PM: his new customer is his (created by him)', exists (select 1 from gc_rec where kind = 'cust' and id = 'C9'));
reset role;
select t_ok('created_by recorded', (select created_by from gc_rec where kind = 'cust' and id = 'C9') = 't.pm1@example.test');
update gc_kv set value = (select jsonb_agg(case when e->>'id' = 'J2' then e || '{"client":"Gamma Walk-in"}'::jsonb else e end) from jsonb_array_elements(value) e) where key = 'projects';
select t_ok('a job names it: the normal rule (that job''s people)', (select who from gc_rec where kind = 'cust' and id = 'C9') = '{t.pm2@example.test,t.sup1@example.test}', (select who::text from gc_rec where kind = 'cust' and id = 'C9'));
select t_as('t.pm1@example.test'); set role authenticated;
select t_ok('PM One: no longer his', not exists (select 1 from gc_rec where kind = 'cust' and id = 'C9'));
reset role;

-- 8. shadow comparison + idempotent re-run --------------------------------------------------------------
select t_ok('shadow: everything matches', (select bool_and(ok) from gc_rec_shadow_check()), (select string_agg(kind || ':' || missing_in_rec || '/' || extra_in_rec || '/' || differ, ' ') from gc_rec_shadow_report where not ok));

select name, case when ok then 'PASS' else 'FAIL' end as result, detail from public.t_results order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from public.t_results;
