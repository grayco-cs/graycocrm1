#!/usr/bin/env python3
"""patch PAYWORDS (12/28, found by the checker's shuffled days 13431 and 15253): a word typed on a bill while its payment is being saved stays.
"Save payment" works from the bill as it was at the click, reads the register (longer on a slow computer or a weak signal) and then put the whole bill back as it was, with the payment on it. A word that
was typed on it, or came in from a colleague, in between was gone everywhere. Now what the payment did not touch is taken from the bill as it is at that moment. Everything about money (payments, totals,
status, history, approval, amount) goes exactly as before.
tools/paydetail_tail.js, index.html. Idempotent. usage: python3 tools/patch_PAYWORDS.py [dir]"""
import os, sys
R = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAIRS = [
 ("function save(id, f){\n  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only admins and the office can change payment details.' });",
  """/* patch PAYWORDS: x = the bill on the screen now, r = as it was at the click, y = r with the payment on it. Words that changed since the click and that the payment did not touch stay; money fields: y's */
var MONEYISH = /pay|paid|balance|amt|amount|total|status|approv|void|check|register|updatedAt|savedAt|^id$|^_/i;
function wordsNow(x, r, y){
  if (x === r) return y; var o = null, j = function(v){ return JSON.stringify(v); };
  Object.keys(x).forEach(function(k){ if (MONEYISH.test(k) || j(x[k]) === j(r[k]) || j(y[k]) !== j(r[k])) return; o = o || Object.assign({}, y); o[k] = x[k]; });
  if (o && s(x.updatedAt) >= s(o.updatedAt)) o.updatedAt = new Date((Date.parse(s(x.updatedAt)) || Date.now()) + 1).toISOString();
  return o || y;
}
function save(id, f){
  if (!canUse()) return Promise.resolve({ ok: false, error: 'Only admins and the office can change payment details.' });"""),
 ("    setInv(function(L){ return L.map(function(x){ return x && String(x.id) === String(r.id) ? y : x; }); });\n    if (r.pid) {", "    setInv(function(L){ return L.map(function(x){ return x && String(x.id) === String(r.id) ? wordsNow(x, r, y) : x; }); });\n    if (r.pid) {"),
]
for name in ('tools/paydetail_tail.js', 'index.html'):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch PAYWORDS' in t: print(name + ': already patched'); continue
    for a, b in PAIRS:
        if t.count(a) != 1: print('patch_PAYWORDS: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched PAYWORDS')
