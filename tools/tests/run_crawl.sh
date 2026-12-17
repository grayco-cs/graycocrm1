#!/bin/bash
# Click every button on the three public sites (customer portal, sub portal, bid site), phone and desktop, offline with made-up data.
# One crawler at a time (each takes 20-60 min on a busy machine). The tables and screenshots of anything broken go to $CRAWL_SHOTS.
# usage: tools/tests/run_crawl.sh [phone|desktop|all]      exit 0 = every button on every site passed
set -u
cd "$(dirname "$0")/../.." || exit 1
export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules} TZ=America/Chicago
rc=0
for t in CUSTPORTAL SUBPORTAL BIDSITE; do
  node "tools/tests/test_CRAWL_$t.mjs" "$(pwd)" "${1:-all}" || { echo "CRAWL $t: FAILED"; rc=1; }
done
exit $rc
