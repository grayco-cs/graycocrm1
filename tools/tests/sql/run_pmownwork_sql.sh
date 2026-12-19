#!/bin/sh
# run_pmownwork_sql.sh [pg-host-or-socket-dir] [port] — patch PAIDCHECKS part C: docs/pm-own-work.sql (the ONE paste) run TWICE on a
# FRESH throw-away local database (the security pieces that were already live before it first), then:
#   · day one: the per-person rule is installed but WAITING (gc_scope_ready false, a PM is not scoped, everything else is on);
#   · the clock moved a day on (made-up): the rule is active by itself, then tools/tests/sql/test_scopestore.sql (the storage checks);
#   · the emergency OFF row turns it off at once.
# Made-up data only; never point it at Supabase.
set -e
H=${1:-${PGHOST:-/tmp/ss-pg-6a5b}}; PORT=${2:-${PGPORT:-55432}}; DB=gc_pmownwork_test
R=$(cd "$(dirname "$0")/../../.." && pwd)
P="psql -h $H -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -X"
ERR=$(mktemp)
$P -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
for f in tools/tests/sql/supabase_shim.sql docs/security-prepare.sql docs/security-data.sql docs/marketing-role.sql docs/pm-own-work.sql docs/pm-own-work.sql; do
  $P -d $DB -f "$R/$f" >/dev/null 2>"$ERR" || { echo "FAILED running $f"; grep -v NOTICE "$ERR" | tail -5; exit 1; }
done
echo "docs/pm-own-work.sql ran twice: OK"
$P -d $DB -At -c "select 'marker row: ' || case when (select count(*) from public.gc_kv where key = 'gc_pm_own_work' and (value->>'v') = '1') = 1 then 'OK' else 'PROBLEM' end"
$P -d $DB -At -c "select 'status day one: ' || public.gc_pm_own_work_status()::text"
$P -d $DB -At -c "select 'day one waiting: ' || case when not public.gc_scope_ready() and (public.gc_pm_own_work_status()->>'stage1')::boolean and (public.gc_pm_own_work_status()->>'rec')::boolean and (public.gc_pm_own_work_status()->>'writeback')::boolean and (public.gc_pm_own_work_status()->>'scope')::boolean then 'OK' else 'PROBLEM' end"
$P -d $DB -c "update public.gc_rollout set first_at = now() - interval '2 days' where step = 'writeback'" >/dev/null
$P -d $DB -At -c "select 'a day later, active by itself: ' || case when public.gc_scope_ready() then 'OK' else 'PROBLEM' end"
$P -d $DB -P pager=off -f "$R/tools/tests/sql/test_scopestore.sql" 2>&1 | grep -v "^NOTICE"
$P -d $DB -c "insert into public.gc_rollout (step) values ('scope_off') on conflict do nothing" >/dev/null
$P -d $DB -At -c "select 'emergency off: ' || case when not public.gc_scope_ready() then 'OK' else 'PROBLEM' end"
