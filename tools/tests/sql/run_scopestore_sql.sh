#!/bin/sh
# run_scopestore_sql.sh [pg-host-or-socket-dir] [port] — patch SCOPESTORE: runs the storage SQL twice (it must be safe to re-run)
# on a FRESH throw-away local database, then tools/tests/sql/test_scopestore.sql. Made-up data only; never point it at Supabase.
set -e
H=${1:-${PGHOST:-/tmp/ss-pg-6a5b}}; PORT=${2:-${PGPORT:-55432}}; DB=gc_scopestore_test
R=$(cd "$(dirname "$0")/../../.." && pwd)
P="psql -h $H -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -X"
$P -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
for f in tools/tests/sql/supabase_shim.sql docs/security-prepare.sql docs/security-data.sql docs/marketing-role.sql \
         docs/storage-probe.sql docs/storage-stage1.sql docs/storage-rec.sql docs/storage-rec-writeback.sql docs/storage-rec-scope.sql \
         docs/storage-stage1.sql docs/storage-rec.sql docs/storage-rec-writeback.sql docs/storage-rec-scope.sql docs/security-lockdown.sql docs/security-data.sql; do
  $P -d $DB -f "$R/$f" >/dev/null 2>"/tmp/ss-sql-err.txt" || { echo "FAILED running $f"; cat /tmp/ss-sql-err.txt | grep -v NOTICE | tail -5; exit 1; }
done
echo "all storage SQL ran twice, then the lockdown + security-data again: OK"
$P -d $DB -c "select count(*) as storage_rules_after_lockdown from pg_policies where policyname in ('gc_scope_kv_lock','gc_ping_read','gc_rec_read','gc_rec_insert','gc_rec_update')"
$P -d $DB -P pager=off -f "$R/tools/tests/sql/test_scopestore.sql" 2>&1 | grep -v "^NOTICE"
