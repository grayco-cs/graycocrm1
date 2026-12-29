#!/usr/bin/env python3
"""patch HOMESTAY (found 12/29 in the phone tests): on a slow start the phone's Home opened by itself on top of the page the person had just opened.
A page picked on Home, or a tap on that page, keeps Home away for a minute; the Home button opens it as always. Test: tools/tests/test_HOMESTAY.mjs. Idempotent."""
import pathlib, sys
h = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = x0 = h.read_text()
A = "  setInterval(function(){ var f=isField(); if(f&&!_was){ injectCSS(); buildTabs(); setTimeout(function(){ if(Date.now()-(window.__gcFhLeft||0)<15000) return;"
L = [(A, "  document.addEventListener('click',function(e){ if(e.isTrusted&&document.getElementById('_gcAppTabs')&&!document.getElementById('_gcJobPick')) window.__gcPageTap=Date.now(); },true);   /* patch HOMESTAY: a tap on a page of the phone app */\n"
      + A.replace("window.__gcFhLeft||0)<15000", "Math.max(window.__gcFhLeft||0,window.__gcPageTap||0))<60000"))]
for a, b in L:
    if b in x: continue
    if x.count(a) != 1: sys.exit('HOMESTAY: anchor found %d times' % x.count(a))
    x = x.replace(a, b)
if x != x0: h.write_text(x)
print('HOMESTAY: ' + ('patched' if x != x0 else 'already patched'))
