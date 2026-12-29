#!/usr/bin/env python3
"""patch OPENFAST (owner 12/28: the CRM opens too slowly) — the same answers, worked out quicker while the CRM opens and saves:
   1. the same-purchase check (netlify/functions/_lib/samebuy.js and its copy in index.html) compared every cost with every other cost; now only
      with those that can be the same: same e-mail, same file, same number, or same vendor within 3 days.
   2. business days between two days are counted once per pair of days (apprslim.js = apprslim-core.js).
   3. "Is this the bill for ...?" looks the bills up by job once (tools/subonce.js = index.html).
   4. the paid-in-full rule reads the invoice list once, not once per job (pmcloseout.js).
   Run again: already patched. Tests: tools/tests/test_OPENFAST_fn.mjs"""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def rd(f): return open(os.path.join(R, f), encoding='utf-8', errors='surrogateescape', newline='').read()
OUT = {}
def once(f, a, b, mark):
    t = OUT.get(f) or rd(f)
    if mark in t: return
    if t.count(a) != 1: sys.exit('OPENFAST: %s: %d of: %s' % (f, t.count(a), a[:80]))
    OUT[f] = t.replace(a, b)

M1 = '/* patch OPENFAST: only the ones that can be the same */'
A1 = """  for (var i = 0; i < L.length; i++) {
    if (gone[N[i].id]) continue;
    for (var j = i + 1; j < L.length; j++) {
      if (gone[N[j].id]) continue;
      var not = """
B1 = """  var IX = Object.create(null), DAY = N.map(function(n){ var t = Date.parse(n.date); return isFinite(t) ? Math.round(t / 864e5) : null; });   """ + M1 + """
  function keys(n, d){ var k = n.nos.map(function(x){ return 'n' + x; }).concat(n.files.map(function(x){ return 'f' + x; })); if (n.mailId) k.push('m' + n.mailId); var v = n.vendor.split(' ')[0]; if (v && d !== null) k.push('v' + v + '|' + d); return k; }
  N.forEach(function(n, i){ keys(n, DAY[i]).forEach(function(k){ (IX[k] = IX[k] || []).push(i); }); });
  function near(i){ var n = N[i], d = DAY[i], v = n.vendor.split(' ')[0], ks = keys(n, null), got = {}, o = []; if (v && d !== null) for (var x = d - 3; x <= d + 3; x++) ks.push('v' + v + '|' + x);
    ks.forEach(function(k){ (IX[k] || []).forEach(function(j){ if (j > i && !got[j]) { got[j] = 1; o.push(j); } }); }); return o.sort(function(a, b){ return a - b; }); }
  for (var i = 0; i < L.length; i++) {
    if (gone[N[i].id]) continue;
    for (var C = near(i), q = 0; q < C.length; q++) {
      var j = C[q]; if (gone[N[j].id]) continue;
      var not = """
for f in ('netlify/functions/_lib/samebuy.js', 'index.html'): once(f, A1, B1, M1)

M2 = '/* patch OPENFAST: once per pair of days */'
A2 = """  var a = ymd(fromMs), b = ymd(toMs), d = new Date(a + 'T12:00:00Z'), n = 0, guard = 0;
"""
B2 = """  var a = ymd(fromMs), b = ymd(toMs), k = a + b; if (BDS[k] !== undefined) return BDS[k];   """ + M2 + """
  var d = new Date(a + 'T12:00:00Z'), n = 0, guard = 0;
"""
A3 = "if (x > b) break; var wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) n++; }\n  return n;\n}"
B3 = "if (x > b) break; var wd = d.getUTCDay(); if (wd !== 0 && wd !== 6) n++; }\n  if (++BDN > 5000) { BDS = {}; BDN = 1; }\n  return (BDS[k] = n);\n}"
for f in ('netlify/functions/_lib/apprslim.js', 'apprslim-core.js'):
    if M2 not in rd(f):
        once(f, A2, B2, M2); t = OUT[f]
        if t.count(A3) != 1 or t.count('function businessDays(') != 1: sys.exit('OPENFAST: end of businessDays in ' + f)
        OUT[f] = t.replace(A3, B3).replace('function businessDays(', 'var BDS = {}, BDN = 0;\nfunction businessDays(')

M4 = '/* OPENFAST: the bills by job, once */'
A4 = "function questions(){ try { var seen = {}; return invs().map(function(o){ return qOf(o, seen); }).filter(Boolean); } catch (e) { return []; } }"
B4 = "function questions(){ try { var seen = {}, l = invs(), on = {}; l.forEach(function(b){ if (free(b)) on[pidOf(b)] = 1; });   " + M4 + "\n  return l.filter(function(o){ return on[pidOf(o)] === 1; }).map(function(o){ return qOf(o, seen); }).filter(Boolean); } catch (e) { return []; } }"
for f in ('tools/subonce.js', 'index.html'): once(f, A4, B4, M4)

M5 = '/* patch OPENFAST: the list once, not per job */'
once('pmcloseout.js', "  var open = arr(C().projects).some(function(p){ if (!p || p.id == null || CORE.isDone(p.status) || !CORE.moneyOpen) return false; var m = CORE.moneyOpen(p, invs(), arr(C().changeOrders));",
     "  var IV = invs(), CO = arr(C().changeOrders);   " + M5 + "\n  var open = arr(C().projects).some(function(p){ if (!p || p.id == null || CORE.isDone(p.status) || !CORE.moneyOpen) return false; var m = CORE.moneyOpen(p, IV, CO);", M5)
M6 = 'IV2 = invs();'
once('pmcloseout.js', "    arr(C().projects).forEach(function(p){\n      if (!p || p.id == null || CORE.isDone(p.status)) return;\n      var mo = CORE.moneyOpen ? CORE.moneyOpen(p, invs(), cos) : null;",
     "    var IV2 = invs(); arr(C().projects).forEach(function(p){\n      if (!p || p.id == null || CORE.isDone(p.status)) return;\n      var mo = CORE.moneyOpen ? CORE.moneyOpen(p, IV2, cos) : null;", M6)
if not OUT: print('OPENFAST: already patched'); sys.exit(0)
for f, t in OUT.items():
    p = os.path.join(R, f); open(p + '.tmp', 'w', encoding='utf-8', errors='surrogateescape', newline='').write(t); os.replace(p + '.tmp', p)
print('OPENFAST: patched ' + ', '.join(sorted(OUT)))
