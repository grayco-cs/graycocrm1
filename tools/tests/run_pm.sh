#!/bin/bash
# patch CRMWATCH part D: what PMs do most, every day — PMDAYONE (a new PM's first days), MULTIPM (many PMs at once) and PMDAILY (a PM's
# everyday flows), one after the other (browser tests: one at a time), offline with made-up data. Prints each test's result and the totals.
# This is what the twice-daily app watch in the team's chat runs.
# usage: tools/tests/run_pm.sh [repo]      exit 0 = no FAIL in any of the three
set -u
REPO="$(cd "${1:-$(dirname "$0")/../..}" && pwd)" || exit 1
cd "$REPO" || exit 1
export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules} TZ=America/Chicago
OUT="${PM_LOGS:-${TMPDIR:-/tmp}/gc-run-pm}"
mkdir -p "$OUT"
tp=0; tf=0; rc=0; lines=()
for t in PMDAYONE MULTIPM PMDAILY; do
  log="$OUT/$t.log"
  echo "== $t =="
  timeout 3600 node "tools/tests/test_$t.mjs" "$REPO" > "$log" 2>&1; code=$?
  p=$(grep -cE '^ *(PASS|✓)' "$log"); f=$(grep -cE '^ *(FAIL|✗)' "$log")
  grep -E '^ *(FAIL|✗)' "$log" | cut -c1-300
  tail -1 "$log" | cut -c1-300
  if [ "$f" -gt 0 ] || [ "$code" -ne 0 -a "$p" -eq 0 ]; then rc=1; fi
  tp=$((tp + p)); tf=$((tf + f))
  lines+=("$t: $p passed, $f failed (exit $code) — $log")
done
echo
echo "== PM tests =="
for l in "${lines[@]}"; do echo "$l"; done
echo "TOTAL: $tp passed, $tf failed"
exit $rc
