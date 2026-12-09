-- tools/tests/test_COACCESS_sql.sh: who may write the company settings (gc_kv 'gc_companies')
insert into public.gc_staff (email, role, active) values ('owner@example.test', 'admin', true), ('pm@example.test', 'staff', true) on conflict do nothing;
insert into public.gc_kv (key, value) values ('gc_companies', '{"list":[],"v":1}'::jsonb), ('projects', '[]'::jsonb) on conflict (key) do nothing;
-- a PM (signed in, not an admin)
set role authenticated; select set_config('request.jwt.claims', '{"role":"authenticated","email":"pm@example.test"}', false);
do $$ begin
  begin update public.gc_kv set value = '{"list":[{"id":"construction","ein":"11-1111111"}],"v":1}'::jsonb where key = 'gc_companies'; exception when others then null; end;
  begin insert into public.gc_kv (key, value) values ('gc_companies__chunk1', '"x"'::jsonb); raise notice '@pm|insert chunk|applied'; exception when others then raise notice '@pm|insert chunk|refused'; end;
end $$;
select '@pm|ein after update|' || coalesce((select value #>> '{list,0,ein}' from public.gc_kv where key = 'gc_companies'), 'unchanged');
update public.gc_kv set value = '[1]'::jsonb where key = 'projects';
select '@pm|writes projects|' || (select value::text from public.gc_kv where key = 'projects');
-- an anonymous browser
reset role; set role anon; select set_config('request.jwt.claims', '{"role":"anon"}', false);
do $$ begin begin insert into public.gc_kv (key, value) values ('gc_companies', '{}'::jsonb) on conflict (key) do update set value = excluded.value; raise notice '@anon|upsert|applied'; exception when others then raise notice '@anon|upsert|refused'; end; end $$;
-- an admin (Owner)
reset role; set role authenticated; select set_config('request.jwt.claims', '{"role":"authenticated","email":"owner@example.test"}', false);
update public.gc_kv set value = '{"list":[{"id":"construction","ein":"22-2222222"}],"v":1}'::jsonb where key = 'gc_companies';
select '@owner|ein after update|' || coalesce((select value #>> '{list,0,ein}' from public.gc_kv where key = 'gc_companies'), 'unchanged');
reset role;
