#!/usr/bin/env bash
# tools/bidsite_health.sh [base-url] — patch BIDSITEOK: is the bid site up? READ-ONLY live probe (owner 12/3: "is the portal working").
# Checks: the page, its current bundle, legal2.js, the app manifest, the trade list (the sign-up's public list), the function's answers
# to a caller who is not signed in (must refuse with 401 — never data), the client-error endpoint answers, and that the OLD bundle names
# a stale page / home-screen app may still ask for are served (not a 404 white screen).
# Writes nothing anywhere (the one POST to client-error is skipped unless HEALTH_PING_ERRLOG=1). Prints no data from the site.
set -u
BASE="${1:-https://bids.grayco-cs.com}"; BASE="${BASE%/}"
FN="$BASE/.netlify/functions/subportal"
pass=0; fail=0
ok(){ if [ "$1" = 1 ]; then echo "PASS $2"; pass=$((pass+1)); else echo "FAIL $2${3:+  ($3)}"; fail=$((fail+1)); fi; }
code(){ curl -s -o /dev/null -w '%{http_code} %{content_type}' --max-time 20 "$@"; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

curl -s --max-time 20 -o "$TMP/index.html" -w '%{http_code}' "$BASE/" > "$TMP/c"; c=$(cat "$TMP/c")
ok $([ "$c" = 200 ] && grep -q 'id="root"' "$TMP/index.html" && echo 1 || echo 0) "the page loads ($BASE/ → $c)"
B=$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' "$TMP/index.html" | head -1)
ok $([ -n "$B" ] && echo 1 || echo 0) "the page names its bundle (${B:-none})"
if [ -n "$B" ]; then r=$(code "$BASE/$B"); ok $(echo "$r" | grep -q '^200 .*javascript' && echo 1 || echo 0) "the bundle is served as JavaScript ($r)"; fi
r=$(code "$BASE/legal2.js"); ok $(echo "$r" | grep -q '^200' && echo 1 || echo 0) "legal2.js ($r)"
r=$(code "$BASE/bids.webmanifest"); ok $(echo "$r" | grep -q '^200' && echo 1 || echo 0) "the app manifest ($r)"

t=$(curl -s --max-time 20 -X POST -H 'Content-Type: application/json' -H "Origin: $BASE" --data '{"action":"trade-list"}' "$FN")
ok $(echo "$t" | grep -q '"trades":\[' && echo 1 || echo 0) "the sign-up trade list answers ($(echo "$t" | grep -o '"trades":\[[^]]*' | tr -cd ',' | wc -c | awk '{print $1+1}') trades)"
for a in load save me client-errors; do
  r=$(curl -s -o "$TMP/r" -w '%{http_code}' --max-time 20 -X POST -H 'Content-Type: application/json' -H "Origin: $BASE" --data "{\"action\":\"$a\",\"keys\":[\"bids\"]}" "$FN")
  ok $([ "$r" = 401 ] && echo 1 || echo 0) "not signed in → '$a' is refused (401, no data)" "got $r"
done
r=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 -X POST -H 'Content-Type: application/json' -H "Origin: $BASE" --data '{"action":"invite-info","invite":"0000000000000000000000000000000000","job":"x"}' "$FN")
ok $([ "$r" = 200 ] && echo 1 || echo 0) "an unknown invite link answers (200, nothing found)" "got $r"
if [ "${HEALTH_PING_ERRLOG:-0}" = 1 ]; then
  r=$(curl -s --max-time 20 -X POST -H 'Content-Type: application/json' -H "Origin: $BASE" --data '{"action":"client-error","kind":"error","message":"health probe","build":"health"}' "$FN")
  ok $(echo "$r" | grep -q '"ok":true' && echo 1 || echo 0) "client-error accepts a report (writes one 'health probe' row)"
fi

# old bundle names (a page opened before an update) — each must be JavaScript, not a 404 page
OLD="Dd9xfSLH DhVcGxIf BG84gPK6 BiXuckGs BiF6mD5j P-MEz28d NMh3XHps BLZPlm_J Do7r3HBd DPdlrJ4O"
bad=""; for n in $OLD; do r=$(code "$BASE/assets/index-$n.js"); echo "$r" | grep -q '^200 .*javascript' || bad="$bad $n($r)"; done
ok $([ -z "$bad" ] && echo 1 || echo 0) "old bundle names still load (no white screen for a stale page)" "$bad"

echo; echo "bid site health: $pass passed, $fail failed"
[ "$fail" = 0 ]
