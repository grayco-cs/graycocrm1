#!/bin/bash
# Run every CRM / portal / bid-site test the way they are meant to run (offline, made-up data).
# usage: tools/tests/run_all.sh <out dir outside the repo> [parallel=3] [list file]
set -u
OUT=${1:?out dir}; P=${2:-3}; LIST=${3:-}
cd "$(dirname "$0")/../.." || exit 1
# the click-every-button crawlers (test_CRAWL_*) run far past the 900 s limit here: tools/tests/run_crawl.sh runs them
ROOT=$(pwd); mkdir -p "$OUT/logs"; : > "$OUT/rc.txt"
export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules} TZ=America/Chicago ROOT OUT
if [ -z "$LIST" ]; then LIST=$OUT/list.txt; ls tools/tests/ | grep -E '^test_.*\.(mjs|js)$' | grep -vE 'SUBIN[V]\.mjs$|^test_PORTALTAPS|^test_CRAWL_' > "$LIST"; fi
one() { t=$1; n=${t%.*}; timeout 900 node "tools/tests/$t" "$ROOT" > "$OUT/logs/$n.log" 2>&1; echo "$? $t" >> "$OUT/rc.txt"; }
export -f one
xargs -P "$P" -I{} bash -c 'one {}' < "$LIST"
# screenshots some tests leave in the repo go to the out dir (never committed)
git status --porcelain --untracked-files=all | awk '$1=="??"{print $2}' | grep -iE '\.(png|jpe?g)$|^tools/tests/shots' | while read f; do mkdir -p "$OUT/stray/$(dirname "$f")"; mv "$f" "$OUT/stray/$f"; done
git checkout -- docs/PLANBUILDER-GAPS.md tools/tests/fixtures 2>/dev/null
echo "total=$(wc -l < "$OUT/rc.txt") failed=$(awk '$1!=0' "$OUT/rc.txt" | wc -l)"
