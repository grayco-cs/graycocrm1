#!/usr/bin/env python3
# patch MATCHOK (owner 12/8): "Accounting is a little confusing for office. Make it easier to use. Her biggest thing is matching invoices
# to jobs, approving CRM matches, and making sure our P&L is correct. CRM should do it but office will approve things that have
# questions — no guessing to match."  (docs/ACCOUNTING-PLAN.md, P1a: no ledger yet)
#
#  0. <script id="gc-patch-matchok"> = netlify/functions/_lib/matchok.js (window._gcMatchOk): THE ONE certain-match rule — an item is
#     filed to a job by itself only on an exact job number / PO, an exact invoice number, or a rule the office approved ("remember this").
#  1. <script id="gc-patch-billmatch"> re-synced with netlify/functions/_lib/billmatch.js: ok() = PO / job number or an approved rule;
#     a street address / the customer's name (one letter off too) is a likely job only (every page finder that calls it: the sub-invoice
#     router, FINDJOB, INVLINK, statements, the accounting scan, GC_AUTO, the money inbox).
#  2. QBCSV's matcher (_gcQbMatch.matchJob: QuickBooks upload, QuickBooks ↔ CRM, card suggestions' memo part): a job name, a customer,
#     an address, a remembered memo → no job (the likely job first in cands); a PO only when written exactly; an approved rule files it.
#  3. ACCTSIMPLE tier(): a QuickBooks row is applied by itself only when its job is certain (job number / PO, QuickBooks invoice #, the
#     invoice it pays, an approved rule, a person's pick) — no more "job name" / "the customer's only job" / learned name → job; a payment
#     only when it names its invoice's number (QBFACT: QuickBooks is fact for amounts, never for jobs).
#  4. MONEY's card suggestions: the vendor's usual job / the address in the memo / a vendor → job rule are "maybe" (candidates), never
#     placed; the card import and "✨ Use the suggestions" place only certain ones. The card-holder / store-town / pattern hints too.
#  5. tools/matchok_tail.js: the ✅ Match & approve screen (Questions · Done by the CRM · Rules · P&L check).
# Already-filed items are not re-checked; a person's decision is never undone (ACCTSTICK). Every anchor must occur exactly once.
# usage: python3 tools/patch_MATCHOK.py [index.html]   (in place; idempotent: prints "already patched" on a rerun)
import os, sys, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_MATCHOK__'
src = open(INDEX, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
MOJS = rd('netlify/functions/_lib/matchok.js').rstrip('\n')
BMJS = rd('netlify/functions/_lib/billmatch.js').rstrip('\n')
TAIL = rd('tools/matchok_tail.js').rstrip('\n')
for j in (MOJS, BMJS): assert '</script' not in j.lower()

def rep(a, b):
    global src
    n = src.count(a); assert n == 1, ('anchor count', n, a[:120]); src = src.replace(a, b)

# ── 0 + 1. the rule (before BILLMATCH, which calls it) + BILLMATCH re-synced ──
OPEN = '<script id="gc-patch-billmatch">\n'
assert src.count(OPEN) == 1
a = src.index(OPEN) + len(OPEN); b = src.index('\n</script>', a)
old_bm = src[a:b]
assert 'function basis(rec, p, opt)' in old_bm and 'MATCHOK' not in old_bm
src = src[:a] + BMJS + src[b:]
rep(OPEN, '<script id="gc-patch-matchok">\n' + MOJS + '\n</script>\n' + OPEN)

# ── 2. QBCSV's matcher: the certain rule over its answer ──
rep("""function matchJob(input, ctx){
  input = input || {}; ctx = ctx || {};
  var jobs = ctx.jobs || jobIndex(ctx.projects), byId = {}; jobs.forEach(function(j){ byId[j.id] = j; });""",
"""/* patch MATCHOK (owner 12/8: "no guessing to match"): the matcher's answer files a row by itself only by the ONE certain rule
   (window._gcMatchOk): the job's number / PO written exactly (never with its letters dropped), an exact QuickBooks invoice #, or a rule
   the office approved. A job name, a customer, an address, a memo remembered from before → no job; that job is first in cands (a question). */
function matchJob(input, ctx){
  var MO = W._gcMatchOk, r = matchJob0(input, ctx);
  if (!MO) return r;
  input = input || {}; ctx = ctx || {};
  var text = [input.memo, input.desc, input.cust, input.klass, input.text].concat((input.lines || []).map(function(l){ return [l.memo, l.desc, l.cust, l.klass].join(' '); })).join(' \\n ');
  var jobs = ctx.jobs || jobIndex(ctx.projects), byId = {}; jobs.forEach(function(j){ byId[j.id] = j; });
  var rr = MO.ruleFor({ vendor: input.name || s(input.cust).split(':')[0], text: text });
  if (rr && byId[s(rr.pid)] && !byId[s(rr.pid)].lost) return { pid: s(rr.pid), conf: 99, how: 'approved', why: 'your remembered rule: ' + MO.ruleText(rr), cands: [{ pid: s(rr.pid), score: 99, how: 'approved', why: 'remembered rule', name: byId[s(rr.pid)].name }] };
  var exact = function(pid){ var J = byId[s(pid)]; return !!J && !!MO.exactNumber(text + ' ' + s(input.num), J.p); };
  r = Object.assign({}, r, { cands: (r.cands || []).map(function(c){ return c && c.how === 'po' && !exact(c.pid) ? Object.assign({}, c, { how: 'po-near' }) : c; }) });
  if (!r.pid) return r;
  var how = r.how === 'po' && !exact(r.pid) ? 'po-near' : r.how;
  if (MO.certain(how)) return r;
  var J0 = byId[s(r.pid)];
  return { pid: '', conf: r.conf, how: how, noBasis: true, guess: s(r.pid), why: 'a likely job, not certain (' + s(r.why) + ') — approve it or pick another',
    cands: r.cands && r.cands.length ? r.cands : [{ pid: s(r.pid), score: r.conf, how: how, why: s(r.why), name: J0 ? J0.name : '' }] };
}
function matchJob0(input, ctx){
  input = input || {}; ctx = ctx || {};
  var jobs = ctx.jobs || jobIndex(ctx.projects), byId = {}; jobs.forEach(function(j){ byId[j.id] = j; });""")

# ── 3. ACCTSIMPLE: applied by itself only when certain ──
TIER = [
("""var HIGH = 70;
function tier(row, o){""",
"""var HIGH = 70;
/* patch MATCHOK (owner 12/8: "no guessing to match"): a row is applied by itself only when its job is CERTAIN — its job number / PO,
   an exact QuickBooks invoice #, the invoice it pays, a rule the office approved, or a person's pick. A job name, the customer's only
   job, a learned name → job or a remembered memo waits as a question with that job suggested. A payment: only when it names its invoice. */
var SURE_HOW = /^(po|qbnum|jobnum|invnum|invoice|approved|picked|manual)$/;
function sure(row){ return !!row.picked || SURE_HOW.test(s(row.match && row.match.how)); }
function poKey(v){ return s(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function payNum(row){ var rec = row.rec || {}, t = row.payRow ? row.payRow.rec : row.target; if (!t) return false; var tn = [t.num, t.invNum, t.qbNum].map(poKey).filter(Boolean), ref = poKey(rec.invRef), n = poKey(rec.num); return (!!ref && tn.indexOf(ref) >= 0) || (!!n && tn.indexOf(n) >= 0); }
function tier(row, o){"""),
("""    if (a === 'pay' && row.reflected) return { t: 'auto' };   /* already counted from the Invoice List: only remembers it */""",
"""    if (a === 'pay' && row.reflected) return { t: 'auto' };   /* already counted from the Invoice List: only remembers it */
    if (a === 'pay' && !row.picked && !payNum(row)) return { t: 'need', why: 'the payment names no invoice number — which invoice is it for?' };   /* patch MATCHOK */"""),
("""    if (row.set && row.set.pid && conf < HIGH && !row.picked) return { t: 'auto', dropPid: true, why: 'the job is not certain' };""",
"""    if (row.set && row.set.pid && !sure(row)) return { t: 'auto', dropPid: true, why: 'the job is not certain' };   /* patch MATCHOK (was: conf < HIGH) */"""),
("""    if (conf < HIGH && !row.picked) return { t: 'need', why: 'not sure of the job (' + s(row.match && row.match.why) + ')' };""",
"""    if (!sure(row)) return { t: 'need', why: 'not sure of the job (' + s(row.match && row.match.why) + ')' };   /* patch MATCHOK (was: conf < HIGH) */"""),
]
for x, y in TIER: rep(x, y)

# ── 4. MONEY: card suggestions — only certain ones are placed ──
rep("""/* { pid, why, conf, how } — how: po | rule | usual | address | '' */
function suggest(o){""",
"""/* patch MATCHOK (owner 12/8: "no guessing to match"): only a PO written exactly or a rule the office approved places a card charge; the
   vendor → job rule, the address in the memo and the vendor's usual job are a "maybe" (cand) the office approves in ✅ Match & approve */
function suggest(o){
  o = o || {}; var r = suggest0(o) || {}, MO = W._gcMatchOk;
  if (MO) { var rr = MO.ruleFor({ vendor: o.vendor || o.desc, text: [o.memo, o.desc].join(' ') }); if (rr && proj(rr.pid) && openJob(proj(rr.pid))) return { pid: s(rr.pid), conf: 99, how: 'approved', why: 'your remembered rule: ' + MO.ruleText(rr) }; }
  if (r.pid && !(MO ? MO.certain(r.how) : r.how === 'po')) return Object.assign({}, r, { pid: '', cand: s(r.pid), why: 'maybe: ' + s(r.why) + ' (not certain — check it)' });
  return r;
}
/* { pid, why, conf, how } — how: po | rule | usual | address | '' */
function suggest0(o){""")
rep("""why: sg.pid ? 'suggested: ' + sg.why : (sg.why || 'no job yet'), sg: sg,""",
"""why: sg.pid ? 'certain: ' + sg.why : (sg.why || 'no job yet'), sg: sg,""")
rep("""  if (base.pid) add(base.pid, base.conf || 75, base.why, base.how || 'rule');""",
"""  if (base.pid) add(base.pid, base.conf || 75, base.why, base.how || 'rule');
  else if (base.cand) add(base.cand, Math.min(70, base.conf || 60), base.why, 'maybe');   /* patch MATCHOK: a "maybe", never placed */""")
rep("""  if (top && top.conf >= 80 && (!sec || top.conf - sec.conf >= 8)) { out.pid = top.pid;""",
"""  if (top && top.conf >= 80 && (!sec || top.conf - sec.conf >= 8) && (!W._gcMatchOk || W._gcMatchOk.certain(top.how))) { out.pid = top.pid;   /* patch MATCHOK: who had the card / the store's town / an earlier charge are hints, never placed */""")

# ── 4a. 🧾 Supplier statement lines: the ship-to address / a ship-to placed on an earlier statement → a likely job (cand), not placed ──
SUP = [("""    if (hits.length) { var la = liveFirst(hits); if (la.length === 1) return take(la[0], 'address', 'the address ' + s(la[0].address).split(',')[0]); la.slice(0, 3).forEach(function(J){ cand(J, 'the address ' + s(J.address).split(',')[0], 88); }); }""",
"""    if (hits.length) { var la = liveFirst(hits); if (la.length === 1 && !W._gcMatchOk) return take(la[0], 'address', 'the address ' + s(la[0].address).split(',')[0]); la.slice(0, 3).forEach(function(J){ cand(J, 'the address ' + s(J.address).split(',')[0] + (W._gcMatchOk ? ' (a likely job, not certain — check it)' : ''), 88); }); }   /* patch MATCHOK: an address is never certain */"""),
("""    if (m && X.byId[m.pid] && !X.byId[m.pid].lost) return take(X.byId[m.pid], 'remembered',""",
"""    if (m && X.byId[m.pid] && !X.byId[m.pid].lost && W._gcMatchOk && mk2[k].indexOf('ship:') === 0) { cand(X.byId[m.pid], 'a person put this ship-to on this job on an earlier statement (not certain — check it)', 86); continue; }   /* patch MATCHOK */
    if (m && X.byId[m.pid] && !X.byId[m.pid].lost) return take(X.byId[m.pid], 'remembered',""")]
for x, y in SUP: rep(x, y)

# ── 4b. the page's "no PO, street address or customer name" notes: an address / customer is no longer enough, so say what is ──
import re
PH = re.compile(r"no PO, street address or customer name of (this|the) job on (it|the bill)")
assert len(PH.findall(src)) == 4, ('phrase count', len(PH.findall(src)))
src = PH.sub(lambda m: 'no PO / job number of ' + m.group(1) + ' job on ' + m.group(2), src)

# ── 5. the screen (after the last script) ──
i = src.rfind('</script>'); assert i > 0; i += len('</script>')
src = src[:i] + '\n' + TAIL + src[i:]
assert MARK in src
open(INDEX, 'w', encoding='utf-8').write(src)

# keep the patches' sources in step (they are not loaded from here; the page is)
def step(path, pairs):
    p = os.path.join(ROOT, path)
    if not os.path.exists(p): return
    t = open(p, encoding='utf-8').read()
    if 'MATCHOK' in t: return
    for x, y in pairs:
        if t.count(x) == 1: t = t.replace(x, y)
    open(p, 'w', encoding='utf-8').write(t)
step('tools/acctsimple_block.js', TIER)
step('tools/supstmt_tail.js', SUP)
print('patched MATCHOK')
