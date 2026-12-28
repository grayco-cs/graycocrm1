#!/usr/bin/env python3
"""tools/patch_COSTREADY.py — patch COSTREADY (checker, 12/28; goes on top of patch ONECOST). The shared job cost lives in /onesource-core.js, which the
page asked for at its very end: on a slow signal every job said "Costs $0" until it came, and for good when it did not come.
  1. the file is asked for right before the cost engine, not at the end of the page;
  2. when it is not there, a job's cost is the page's own count (what the screens showed before), never $0.
usage: python3 tools/patch_COSTREADY.py   (idempotent: a second run says "already patched"). Test: tools/tests/test_ONECOST_fn.mjs part 6."""
import os, sys
P = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html'); t = open(P, encoding='utf-8', newline='').read()
if 'patch COSTREADY' in t: print('already patched'); sys.exit(0)
def rep(a, b):
    global t
    if t.count(a) != 1: print('patch_COSTREADY: %d times: %s' % (t.count(a), a[:120])); sys.exit(1)
    t = t.replace(a, b)
TAG = '<script src="onesource-core.js"></script>'
rep(TAG + '\n', '')
i = t.rindex('<script', 0, t.index('patch ONECOST: every cost once, counted by the shared rule'))
t = t[:i] + TAG + '   <!-- patch COSTREADY: the shared rules, before the first job cost is drawn -->\n' + t[i:]
rep("  window._gcJobCost = function(pid){ var z = { total: 0, paid: 0, open: 0, waiting: 0, n: 0 }; try{ var r = allCosts(); return (r && r.jobs[", """  /* patch COSTREADY: the shared rules did not load: the page's own count, as before, never $0 */
  function plain(pid){ var z = { rows: [], total: 0 }; try{ compute({ jobsOnly: true }).rows.forEach(function(e){ if(pidOf(e) !== String(pid)) return; var a = num(e.amt!=null ? e.amt : e.amount); z.total += a; z.rows.push({ e: e, v: e, pid: pidOf(e), amt: a, on: String(e.date||'').slice(0,10), bill: null, line: true }); }); }catch(e){} z.total = Math.round(z.total*100)/100; return z; }
  window._gcJobCost = function(pid){ var z = { total: 0, paid: 0, open: 0, waiting: 0, n: 0 }; try{ var r = allCosts(); if(!r){ r = plain(pid); return { total: r.total, paid: r.total, open: 0, waiting: 0, n: r.rows.length }; } return (r && r.jobs[""")
rep("window._gcJobCostRows = function(pid){ try{ var r = allCosts(); if(!r) return [];", "window._gcJobCostRows = function(pid){ try{ var r = allCosts(); if(!r) return plain(pid).rows;")
open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print('patched COSTREADY')
