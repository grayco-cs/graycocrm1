#!/bin/sh
# test_COACCESS_sql.sh "<psql connection args>" — runs docs/company-settings-guard.sql on an EMPTY scratch Postgres (never Supabase,
# never production) after a minimal Supabase stand-in and docs/security-data.sql, then checks: a PM's / an anonymous write to the
# company settings (gc_kv 'gc_companies') is refused, an admin's is applied, a PM's write to any other key is untouched.
# Example (a throw-away local cluster): sh tools/tests/test_COACCESS_sql.sh "-h /dev/shm/coaccpg -p 55471 -U postgres"
set -e
C="$1"; DB=gc_coaccess_test_$$
H=$(cd "$(dirname "$0")/../.." && pwd)
psql $C -q -c "create database $DB"
P="psql $C -q -d $DB -v ON_ERROR_STOP=1"
$P -f "$H/tools/tests/officefull_sql/prelude.sql" >/dev/null 2>&1
for f in security-prepare security-data; do $P -f "$H/docs/$f.sql" >/dev/null 2>&1 || true; done
OUT=$($P -f "$H/docs/company-settings-guard.sql" 2>&1 | grep -v NOTICE)
OUT2=$($P -f "$H/docs/company-settings-guard.sql" 2>&1 | grep -v NOTICE)   # twice: it is safe to run again
echo "$OUT$OUT2" | grep -q 'PROBLEM\|ERROR' && { echo "$OUT$OUT2"; echo "FAIL: the check list has a PROBLEM"; psql $C -q -c "drop database $DB"; exit 1; }
R=$(psql $C -q -d $DB -At -F'|' -f "$H/tools/tests/coaccess_sql/check.sql" 2>&1 | sed -n 's/.*\(@[a-z]*|.*\)$/\1/p')
psql $C -q -c "drop database $DB"
fail=0; n=0
want(){ n=$((n+1)); echo "$R" | grep -qxF "@$1|$2|$3" || { echo "FAIL: $1 $2 -> expected $3 (got: $(echo "$R" | grep -F "@$1|$2|" | cut -d'|' -f3))"; fail=1; }; }
want pm 'ein after update' unchanged
want pm 'insert chunk' refused
want pm 'writes projects' '[1]'
want anon upsert refused
want owner 'ein after update' 22-2222222
[ $fail = 0 ] && echo "COACCESS sql: $n checks passed" || exit 1
