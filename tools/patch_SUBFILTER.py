#!/usr/bin/env python3
"""patch SUBFILTER (owner 12/16): blocked / unapproved / archived subs never appear in a staff sub picker, matcher, suggestion or
send list — one shared filter, window._gcSubOk (tools/subfilter_early.js, in <head>).

"I added a voice note it said knockout flooring … those should never be going to any sub and they aren't approved, I should've
never seen them ever anywhere"

Why it leaked: patch PORTALSUBS copies EVERY bid-portal account into the CRM's Subs list (pending / suspended too, marked
portalHold / portal.status), and patch SUBBLOCK marks a blocked one ⛔ Do not use — but most pickers read window._crm.subs as it is
(the 🎤 voice note's sub matcher only dropped deleted ones), so an unapproved or blocked sub was matched, suggested and offered.

The call sites (each now goes through window._gcSubOk / _gcSubsOk):
  1. patch AUTAI / VOICESCHED  vsSubs()         — the 🎤 voice note's sub matcher + the "Who (sub / crew)" suggestions
  2. Find a Sub                _gcOpenSubSearch  — the list
  3. patch APPTSCHED           subsAll()         — 🛠 Schedule work → the sub picker
  4. patch SCHEDPICK           subs()            — the sub / vendor name suggestions
  5. patch PORTALDOCS2         search hits + the ➕ Make a document sub picker (posts files to a sub's portal)
  6. patch SCOPESEND           subsList()        — who on the job can get the scope
  7. patch SUBSYNC (bid portal) rows()           — 🏗 Bid portal → 👷 Subs (the invite list)
  8. patch GIVESUB             drawList()        — ➕ Give a sub this job
  9. patch SUBJOBS             nearSubs()        — "did you mean" sub suggestions
Usage: python3 tools/patch_SUBFILTER.py [repo root]   (idempotent)
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'):
    ROOT = os.path.dirname(ROOT) or '.'
rel = 'index.html'
P = os.path.join(ROOT, rel)
s = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_SUBFILTER__'
if MARK in s:
    print('index.html already patched (SUBFILTER)')
    sys.exit(0)


def rep(s, old, new):
    n = s.count(old)
    assert n == 1, (n, old[:140])
    return s.replace(old, new)


block = open(os.path.join(ROOT, 'tools/subfilter_early.js'), encoding='utf-8').read().rstrip('\n')
s = rep(s, '  <head>\n<script id="gc-patch-phoneperf-early">',
        '  <head>\n<script id="gc-patch-subfilter">\n' + block + '\n</script>\n<script id="gc-patch-phoneperf-early">')

OK = "(window._gcSubsOk || function(l){ return l; })"

# 1. the voice note's sub matcher + Who suggestions
s = rep(s, "function vsSubs(){ return arr(crm().subs).filter(function(x){ return x.deleted !== true && s(x.name); }); }",
        "function vsSubs(){ return " + OK + "(arr(crm().subs)).filter(function(x){ return x.deleted !== true && s(x.name); }); }   /* patch SUBFILTER: never a blocked / unapproved sub */")
# 2. Find a Sub
s = rep(s, "    var subs=(crm.subs||[]).slice();\n",
        "    var subs=" + OK + "((crm.subs||[]).slice());   /* patch SUBFILTER */\n")
# 3. APPTSCHED: Schedule work → sub picker
s = rep(s, "function subsAll(){ var seen = {}, out = []; arr(C().subs).forEach(function(r){ if (r && r.id && !seen[r.id] && !r.deleted && !/inactive|archiv/i.test(s(r.status))) {",
        "function subsAll(){ var seen = {}, out = []; " + OK + "(arr(C().subs)).forEach(function(r){ if (r && r.id && !seen[r.id] && !r.deleted && !/inactive|archiv/i.test(s(r.status))) {   /* patch SUBFILTER */")
# 4. SCHEDPICK names
s = rep(s, "function subs(){ var o = {}; arr(crm().subs).concat(arr(crm().vendors)).forEach(function(x){ var n = s(x && (x.company || x.name)); if (n) o[n] = 1; }); return Object.keys(o).sort(); }",
        "function subs(){ var o = {}; " + OK + "(arr(crm().subs).concat(arr(crm().vendors))).forEach(function(x){ var n = s(x && (x.company || x.name)); if (n) o[n] = 1; }); return Object.keys(o).sort(); }   /* patch SUBFILTER */")
# 5. PORTALDOCS2: search hits + Make a document
s = rep(s, "      : subsAll().filter(function(x){ return low([x.name, x.company].join(' ')).indexOf(t) > -1; }).slice(0, 5)",
        "      : " + OK + "(subsAll()).filter(function(x){ return low([x.name, x.company].join(' ')).indexOf(t) > -1; }).slice(0, 5)   /* patch SUBFILTER */\n       ")
s = rep(s, "  var subOpts = (subsJob.length ? subsJob : subsAll()).filter(function(x, i, a){ return a.indexOf(x) === i; });",
        "  var subOpts = " + OK + "(subsJob.length ? subsJob : subsAll()).filter(function(x, i, a){ return a.indexOf(x) === i; });   /* patch SUBFILTER */")
# 6. SCOPESEND: who on the job can get it
s = rep(s, "  arr(crm().subs).concat(arr(crm().vendors)).forEach(function(r){ if (!r || typeof r !== 'object' || !r.id || seen[r.id]) return; if (!(r.isSub === true || (r.isSub === undefined && (r.trade || r.cat === 'Sub')))) return; seen[r.id] = 1; out.push(r); });",
        "  " + OK + "(arr(crm().subs).concat(arr(crm().vendors))).forEach(function(r){ if (!r || typeof r !== 'object' || !r.id || seen[r.id]) return; if (!(r.isSub === true || (r.isSub === undefined && (r.trade || r.cat === 'Sub')))) return; seen[r.id] = 1; out.push(r); });   /* patch SUBFILTER */")
# 7. bid portal → Subs (invite list)
s = rep(s, "    if (r && low(r.subFlag) === 'dnu') return;\n    out.push(Object.assign({}, x, { _rec: r,",
        "    if (r && low(r.subFlag) === 'dnu') return;\n    if (r && W._gcSubOk && !W._gcSubOk(r)) return;   /* patch SUBFILTER: blocked / not approved */\n"
        "    if (W._gcSubOk && /pending|denied|suspend|block|reject|archiv/i.test(s(x.status))) return;\n    out.push(Object.assign({}, x, { _rec: r,")
s = rep(s, "    if (!v || !v.isSub || v.deleted || v._deleted || tomb(v.id) || low(v.subFlag) === 'dnu') return;",
        "    if (!v || !v.isSub || v.deleted || v._deleted || tomb(v.id) || low(v.subFlag) === 'dnu' || (W._gcSubOk && !W._gcSubOk(v))) return;   /* patch SUBFILTER */")
# 8. GIVESUB
s = rep(s, "function onSub(sb){ var on = arr(SJ() && SJ().subs ? SJ().subs() : []); return on; }",
        "function onSub(sb){ var on = " + OK + "(arr(SJ() && SJ().subs ? SJ().subs() : [])); return on; }   /* patch SUBFILTER */")
# 9. SUBJOBS nearSubs
s = rep(s, "  return oneEach(subs().filter(function(x){ var a = norm(x.name), c = norm(x.company);",
        "  return oneEach(" + OK + "(subs()).filter(function(x){ var a = norm(x.name), c = norm(x.company);   /* patch SUBFILTER */\n   ")
open(P, 'w', encoding='utf-8').write(s)
print('index.html patched (SUBFILTER)')
