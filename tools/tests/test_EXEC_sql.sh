#!/bin/sh
# test_EXEC_sql.sh "<psql connection args>" — runs docs/executive-role.sql on an EMPTY scratch Postgres (never Supabase, never
# production) after a minimal Supabase stand-in and the security files it builds on, then checks what an Executive, an Owner, the
# office and a PM may do: ordinary edits logged with the version before; a bulk archive / a whole-list delete held; an Owner's record,
# the Admin role, owner alert routing and the bank details refused; daily backups / data-entry mode behind the switches; the log
# unreadable and uncleared by an Executive; a locked Executive refused; a PM untouched; a lock ends sessions (server only, never
# an Owner's); an Executive marked terminated in Employees is locked by the database at once.
# Example (a throw-away local cluster): sh tools/tests/test_EXEC_sql.sh "-h /dev/shm/execpg -p 55439 -U postgres"
set -e
C="$1"; DB=gc_exec_test_$$
H=$(cd "$(dirname "$0")/../.." && pwd)
psql $C -q -c "create database $DB"
P="psql $C -q -d $DB -v ON_ERROR_STOP=1"
$P -f "$H/tools/tests/officefull_sql/prelude.sql" >/dev/null 2>&1
for f in security-prepare security-data role-profiles team-roles marketing-role google-tokens admin-data office-full-access; do $P -f "$H/docs/$f.sql" >/dev/null 2>&1; done
OUT=$($P -f "$H/docs/executive-role.sql" 2>&1 | grep -v NOTICE)
OUT2=$($P -f "$H/docs/executive-role.sql" 2>&1 | grep -v NOTICE)   # twice: it is safe to run again
echo "$OUT$OUT2" | grep -q PROBLEM && { echo "$OUT"; echo "FAIL: the check list has a PROBLEM"; psql $C -q -c "drop database $DB"; exit 1; }
R=$(psql $C -q -d $DB -At -F'|' -f "$H/tools/tests/exec_sql/check.sql" 2>/dev/null | grep '^@')
psql $C -q -c "drop database $DB"
fail=0; n=0
want(){ n=$((n+1)); echo "$R" | grep -qxF "@$1|$2|$3" || { echo "FAIL: $1 $2 -> expected $3 (got: $(echo "$R" | grep -F "@$1|$2|" | cut -d'|' -f3))"; fail=1; }; }
want gm 'edit applied' Renamed
want gm 'edit logged with before' 1
want gm 'bulk archive applied (of 25)' 0
want gm 'bulk archive held' 1
want gm 'list delete applied' no
want gm 'change an Owner phone' refused
want gm 'make a PM Admin' refused
want gm 'change a PM phone' applied
want owner 'make a PM Admin' applied
want gm 'owner roles changed' false
want gm 'bank changed' 000000000
want gm 'data-entry mode changed' false
want gm 'reads daily backups' 0
want gm 'reads the activity log' 0
want office 'bank changed' 000000000
want owner 'bank changed' 333333333
want owner 'data-entry mode changed' owner
want owner 'reads the activity log' true
want gm+grant 'reads daily backups' 1
want gm+grant 'data-entry mode changed' gm
want gm 'clear the log' refused
want pm 'writes a staff key' 1
want pm 'logged' 0
want 'gm locked' 'reads projects' 0
want browser 'ends sessions itself' refused
want server "ends an Owner's sessions" -2
want 'coo active' locked false
want 'coo terminated' locked 'true terminated (pending)'
want 'coo terminated' 'sessions left' 0
want 'coo terminated' 'refresh tokens live' 0
want owner 'sessions left' 1
want 'coo terminated' logged 1
[ $fail = 0 ] && echo "EXEC sql: $n checks passed" || exit 1
