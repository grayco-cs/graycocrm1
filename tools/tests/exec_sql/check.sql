-- tools/tests/test_EXEC_sql.sh: who may do what after docs/executive-role.sql (a scratch Postgres only; made-up rows)
-- prints "<who>|<check>|<result>"
create table public.zz_out (n serial, who text, chk text, res text);
grant all on public.zz_out to authenticated; grant usage on sequence public.zz_out_n_seq to authenticated;
insert into public.gc_staff (email, name, role, active) values ('gm@grayco-cs.com', 'Demo GM', 'admin', true) on conflict (email) do nothing;
update public.gc_staff set admin_tier = 'executive', exec_title = 'General Manager', exec_code = 'XGM12', exec_grants = '{}'::jsonb where email = 'gm@grayco-cs.com';
insert into public.gc_kv (key, value) values
  ('users', '[{"id":"U1","name":"Owner A","email":"wjohnson@grayco-cs.com","role":"Admin","phone":"9015550101"},{"id":"U3","name":"Demo GM","email":"gm@grayco-cs.com","role":"Admin"},{"id":"U4","name":"Demo PM","email":"sbiffle@grayco-cs.com","role":"Project Manager","phone":"9015550104"}]'),
  ('projects', (select jsonb_agg(jsonb_build_object('id', 'P' || g, 'name', 'Job ' || g)) from generate_series(1, 40) g)),
  ('leads', '[{"id":"L1"},{"id":"L2"}]'),
  ('gc_ach_details', '{"routing":"000000000"}'), ('gc_owner_roles', '{}'), ('gc_automation_pause', '{"on":false}'),
  ('gc_dailybackup_2026-12-01', '{}')
on conflict (key) do update set value = excluded.value;

create or replace function pg_temp.as_(e text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'email', e)::text, true); end $$;

-- 1. an ordinary edit by the Executive: applied and logged with the version before
begin; set local role authenticated; select pg_temp.as_('gm@grayco-cs.com');
update public.gc_kv set value = jsonb_set(value, '{0,name}', '"Renamed"') where key = 'projects';
commit;
insert into zz_out (who, chk, res) select 'gm', 'edit applied', (select value -> 0 ->> 'name' from gc_kv where key = 'projects');
insert into zz_out (who, chk, res) select 'gm', 'edit logged with before', (select count(*)::text from gc_exec_audit where actor_email = 'gm@grayco-cs.com' and target = 'projects' and before is not null);
-- 2. bulk archive of 25 → held, not applied
begin; set local role authenticated; select pg_temp.as_('gm@grayco-cs.com');
update public.gc_kv set value = (select jsonb_agg(case when (e ->> 'id') ~ '^P([1-9]|1[0-9]|2[0-5])$' then e || '{"archived":true}' else e end) from jsonb_array_elements(value) e) where key = 'projects';
commit;
insert into zz_out (who, chk, res) select 'gm', 'bulk archive applied (of 25)', (select count(*)::text from gc_kv, jsonb_array_elements(value) e where key = 'projects' and e ->> 'archived' = 'true');
insert into zz_out (who, chk, res) select 'gm', 'bulk archive held', (select count(*)::text from gc_exec_holds where actor_email = 'gm@grayco-cs.com' and status = 'held' and cnt = 25);
-- 3. deleting a whole list → held
begin; set local role authenticated; select pg_temp.as_('gm@grayco-cs.com');
delete from public.gc_kv where key = 'leads';
commit;
insert into zz_out (who, chk, res) select 'gm', 'list delete applied', (select case when exists (select 1 from gc_kv where key = 'leads') then 'no' else 'yes' end);
-- 4. an Owner's record / the Admin role
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"gm@grayco-cs.com"}', true); set local role authenticated;
  update public.gc_kv set value = jsonb_set(value, '{0,phone}', '"9015559999"') where key = 'users';
  insert into zz_out (who, chk, res) values ('gm', 'change an Owner phone', 'applied');
exception when others then reset role; insert into zz_out (who, chk, res) values ('gm', 'change an Owner phone', 'refused');
end $$;
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"gm@grayco-cs.com"}', true); set local role authenticated;
  update public.gc_kv set value = jsonb_set(value, '{2,role}', '"Admin"') where key = 'users';
  insert into zz_out (who, chk, res) values ('gm', 'make a PM Admin', 'applied');
exception when others then reset role; insert into zz_out (who, chk, res) values ('gm', 'make a PM Admin', 'refused');
end $$;
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"gm@grayco-cs.com"}', true); set local role authenticated;
  update public.gc_kv set value = jsonb_set(value, '{2,phone}', '"9015550199"') where key = 'users';
  insert into zz_out (who, chk, res) values ('gm', 'change a PM phone', 'applied');
exception when others then reset role; insert into zz_out (who, chk, res) values ('gm', 'change a PM phone', 'refused: ' || sqlerrm);
end $$;
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"wjohnson@grayco-cs.com"}', true); set local role authenticated;
  update public.gc_kv set value = jsonb_set(value, '{2,role}', '"Admin"') where key = 'users';
  insert into zz_out (who, chk, res) values ('owner', 'make a PM Admin', 'applied');
exception when others then reset role; insert into zz_out (who, chk, res) values ('owner', 'make a PM Admin', 'refused: ' || sqlerrm);
end $$;
-- 5. owner-only keys
begin; set local role authenticated; select pg_temp.as_('gm@grayco-cs.com');
update public.gc_kv set value = '{"owner1":"U3"}' where key = 'gc_owner_roles';
update public.gc_kv set value = '{"routing":"111111111"}' where key = 'gc_ach_details';
update public.gc_kv set value = '{"on":true}' where key = 'gc_automation_pause';
insert into zz_out (who, chk, res) select 'gm', 'reads daily backups', (select count(*)::text from gc_kv where key like 'gc_dailybackup%');
insert into zz_out (who, chk, res) select 'gm', 'reads the activity log', (select count(*)::text from gc_exec_audit);
commit;
insert into zz_out (who, chk, res) select 'gm', 'owner roles changed', (select (value ->> 'owner1') is not null from gc_kv where key = 'gc_owner_roles')::text;
insert into zz_out (who, chk, res) select 'gm', 'bank changed', (select value ->> 'routing' from gc_kv where key = 'gc_ach_details');
insert into zz_out (who, chk, res) select 'gm', 'data-entry mode changed', (select value ->> 'on' from gc_kv where key = 'gc_automation_pause');
begin; set local role authenticated; select pg_temp.as_('office@grayco-cs.com');
update public.gc_kv set value = '{"routing":"222222222"}' where key = 'gc_ach_details';
commit;
insert into zz_out (who, chk, res) select 'office', 'bank changed', (select value ->> 'routing' from gc_kv where key = 'gc_ach_details');
begin; set local role authenticated; select pg_temp.as_('wjohnson@grayco-cs.com');
update public.gc_kv set value = '{"routing":"333333333"}' where key = 'gc_ach_details';
update public.gc_kv set value = '{"on":false,"by":"owner"}' where key = 'gc_automation_pause';
insert into zz_out (who, chk, res) select 'owner', 'reads the activity log', (select (count(*) > 0)::text from gc_exec_audit);
commit;
insert into zz_out (who, chk, res) select 'owner', 'bank changed', (select value ->> 'routing' from gc_kv where key = 'gc_ach_details');
insert into zz_out (who, chk, res) select 'owner', 'data-entry mode changed', (select value ->> 'by' from gc_kv where key = 'gc_automation_pause');
-- 6. the Export / purge switches
update public.gc_staff set exec_grants = '{"export":true,"purge":true}'::jsonb where email = 'gm@grayco-cs.com';
begin; set local role authenticated; select pg_temp.as_('gm@grayco-cs.com');
insert into zz_out (who, chk, res) select 'gm+grant', 'reads daily backups', (select count(*)::text from gc_kv where key like 'gc_dailybackup%');
update public.gc_kv set value = '{"on":true,"by":"gm"}' where key = 'gc_automation_pause';
commit;
insert into zz_out (who, chk, res) select 'gm+grant', 'data-entry mode changed', (select value ->> 'by' from gc_kv where key = 'gc_automation_pause');
-- 7. the log cannot be cleared by an Executive
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"gm@grayco-cs.com"}', true); set local role authenticated;
  delete from public.gc_exec_audit;
  insert into zz_out (who, chk, res) values ('gm', 'clear the log', 'applied');
exception when others then reset role; insert into zz_out (who, chk, res) values ('gm', 'clear the log', 'refused');
end $$;
-- 8. a PM is untouched by all this
begin; set local role authenticated; select pg_temp.as_('sbiffle@grayco-cs.com');
insert into public.gc_kv (key, value) values ('zz_pm_note', '[{"id":"N1"}]') on conflict (key) do update set value = excluded.value;
commit;
insert into zz_out (who, chk, res) select 'pm', 'writes a staff key', (select count(*)::text from gc_kv where key = 'zz_pm_note');
insert into zz_out (who, chk, res) select 'pm', 'logged', (select count(*)::text from gc_exec_audit where actor_email = 'sbiffle@grayco-cs.com');
-- 9. a locked Executive
update public.gc_staff set active = false, exec_locked_at = now() where email = 'gm@grayco-cs.com';
begin; set local role authenticated; select pg_temp.as_('gm@grayco-cs.com');
insert into zz_out (who, chk, res) select 'gm locked', 'reads projects', (select count(*)::text from gc_kv where key = 'projects');
commit;
-- 10. 🔒 sessions end; an Executive marked terminated in Employees is locked by whoever saves it (a stand-in for Supabase's auth tables)
create table if not exists auth.users (id uuid primary key, email text);
create table if not exists auth.sessions (id uuid primary key, user_id uuid);
create table if not exists auth.refresh_tokens (id bigserial primary key, user_id varchar(255), session_id uuid, revoked boolean);
insert into auth.users values ('00000000-0000-0000-0000-0000000000c0', 'coo@grayco-cs.com'), ('00000000-0000-0000-0000-0000000000a1', 'wjohnson@grayco-cs.com');
insert into auth.sessions values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c0'), ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000a1');
insert into auth.refresh_tokens (user_id, session_id, revoked) values ('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-0000000000d1', false), ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d2', false);
insert into public.gc_staff (email, name, role, active) values ('coo@grayco-cs.com', 'Demo COO', 'admin', true) on conflict (email) do nothing;
update public.gc_staff set admin_tier = 'executive', exec_title = 'COO', exec_code = 'XCO34', active = true, exec_locked_at = null where email = 'coo@grayco-cs.com';
do $$ begin
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"gm@grayco-cs.com"}', true); set local role authenticated;
  perform public.gc_exec_end_sessions('coo@grayco-cs.com');
  insert into zz_out (who, chk, res) values ('browser', 'ends sessions itself', 'applied');
exception when others then reset role; insert into zz_out (who, chk, res) values ('browser', 'ends sessions itself', 'refused');
end $$;
insert into zz_out (who, chk, res) select 'server', 'ends an Owner''s sessions', public.gc_exec_end_sessions('wjohnson@grayco-cs.com')::text;
begin; set local role authenticated; select pg_temp.as_('wjohnson@grayco-cs.com');
update public.gc_kv set value = value || '[{"id":"U9","name":"Demo COO","email":"coo@grayco-cs.com","role":"Admin","status":"Active"}]'::jsonb where key = 'users';
commit;
insert into zz_out (who, chk, res) select 'coo active', 'locked', (select (exec_locked_at is not null)::text from gc_staff where email = 'coo@grayco-cs.com');
begin; set local role authenticated; select pg_temp.as_('wjohnson@grayco-cs.com');
update public.gc_kv set value = (select jsonb_agg(case when e ->> 'email' = 'coo@grayco-cs.com' then e || '{"status":"Terminated"}' else e end) from jsonb_array_elements(value) e) where key = 'users';
commit;
insert into zz_out (who, chk, res) select 'coo terminated', 'locked', (select (active = false and exec_locked_at is not null)::text || ' ' || coalesce(exec_lock_how, '') from gc_staff where email = 'coo@grayco-cs.com');
insert into zz_out (who, chk, res) select 'coo terminated', 'sessions left', (select count(*)::text from auth.sessions where user_id = '00000000-0000-0000-0000-0000000000c0');
insert into zz_out (who, chk, res) select 'coo terminated', 'refresh tokens live', (select count(*)::text from auth.refresh_tokens where user_id = '00000000-0000-0000-0000-0000000000c0' and revoked is not true);
insert into zz_out (who, chk, res) select 'owner', 'sessions left', (select count(*)::text from auth.sessions where user_id = '00000000-0000-0000-0000-0000000000a1');
insert into zz_out (who, chk, res) select 'coo terminated', 'logged', (select count(*)::text from gc_exec_audit where action = 'lock' and target = 'coo@grayco-cs.com');
select '@' || who, chk, res from zz_out order by n;
